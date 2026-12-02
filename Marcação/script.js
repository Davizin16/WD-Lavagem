document.addEventListener("DOMContentLoaded", iniciarMarcacao);

const servicosDaPagina = [
  ["resumo-lavagem-completa", "Lavagem Completa", "btn-lavagem-completa"],
  ["resumo-lavagem-simples", "Lavagem Simples", "btn-lavagem-simples"],
  ["resumo-farol", "Revitalização de Faróis", "btn-farol"],
  ["resumo-polimento", "Polimento", "btn-polimento"],
  ["resumo-estofe", "Lavagem de Estofos", "btn-estofe"],
  ["resumo-ozonio", "Higienização de Ozônio", "btn-ozonio"],
  ["resumo-higienizacao", "Higienização", "btn-higienizacao"],
  ["resumo-vitrificacao", "Vitrificação", "btn-vitrificacao"],
  [
    "resumo-descontaminacao",
    "Descontaminação de Pintura",
    "btn-descontaminacao",
  ],
];

let precosServicos = new Map();

function normalizar(texto = "") {
  return String(texto)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function digitos(texto = "") {
  return String(texto).replace(/\D/g, "");
}

function dataLocalISO(data) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

async function iniciarMarcacao() {
  if (typeof supabaseClient === "undefined") {
    alert("Não foi possível ligar ao Supabase.");
    return;
  }

  const form = document.getElementById("form-marcacao");
  const campoData = document.getElementById("data");
  const campoTelefone = document.getElementById("telefone");
  const campoNome = document.getElementById("nome");
  const seletorCarro = document.getElementById("lavagem-select");
  const peloAnimal = document.getElementById("pelo-animal");
  const textoData = document.querySelector("#dt-confirm p");
  const textoHora = document.querySelector("#hr-confirm p");
  const botoesHora = [...document.querySelectorAll(".horarios button")];

  if (!form || !campoData || !campoTelefone || !campoNome) {
    console.error("Falta algum campo obrigatório do formulário.");
    return;
  }

  campoData.min = dataLocalISO(new Date());

  await carregarPrecos();
  restaurarCliente();

  servicosDaPagina.forEach(([idResumo, , idBotao]) => {
    const botao = document.getElementById(idBotao);
    const resumo = document.getElementById(idResumo);

    if (!botao || !resumo) return;

    botao.addEventListener("click", () => {
      resumo.style.display = "flex";
      atualizarResumoPreco();
    });

    resumo.querySelector(".remove-serv")?.addEventListener("click", () => {
      resumo.style.display = "none";
      atualizarResumoPreco();
    });
  });

  seletorCarro?.addEventListener("change", () => {
    atualizarPrecoLavagem();
    atualizarResumoPreco();
  });

  // O checkbox atualiza o total mostrado antes de enviar o formulário.
  peloAnimal?.addEventListener("change", atualizarResumoPreco);

  campoData.addEventListener("change", async () => {
    if (textoData) {
      const partes = campoData.value.split("-");
      textoData.textContent =
        partes.length === 3
          ? `Data: ${partes[2]}/${partes[1]}/${partes[0]}`
          : "Data:";
    }

    limparHoraSelecionada();
    await atualizarHorariosDisponiveis();
  });

  botoesHora.forEach((botao) => {
    botao.type = "button";

    botao.addEventListener("click", () => {
      if (botao.disabled) return;

      botoesHora.forEach((outro) => outro.classList.remove("hora-selecionada"));

      botao.classList.add("hora-selecionada");

      if (textoHora) {
        textoHora.textContent = `Hora: ${botao.textContent.trim()}`;
      }
    });
  });

  campoTelefone.addEventListener("blur", restaurarCliente);
  campoTelefone.addEventListener("input", restaurarCliente);

  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    const nome = campoNome.value.trim();
    const telefone = campoTelefone.value.trim();
    const dia = campoData.value;
    const horaBotao = document.querySelector(
      ".horarios button.hora-selecionada",
    );
    const hora = horaBotao?.textContent.trim();

    const escolhidos = servicosDaPagina.filter(([id]) => {
      const resumo = document.getElementById(id);
      return resumo && getComputedStyle(resumo).display !== "none";
    });

    if (!nome || !telefone || !dia || !hora || escolhidos.length === 0) {
      alert(
        "Preencha nome, telefone, data, hora e escolha pelo menos um serviço.",
      );
      return;
    }

    if (dia < dataLocalISO(new Date())) {
      alert("Escolha uma data de hoje em diante.");
      return;
    }

    const lavagemSelecionada = escolhidos.some(
      ([id]) => id === "resumo-lavagem-completa",
    );

    if (lavagemSelecionada && !seletorCarro?.value) {
      alert("Selecione o tipo de carro para a lavagem completa.");
      return;
    }

    const indisponiveis = await consultarHorariosIndisponiveis(dia);
    if (!indisponiveis) return;

    if (indisponiveis.diaBloqueado || indisponiveis.horas.has(hora)) {
      alert("Esse horário já não está disponível. Escolha outro.");
      await atualizarHorariosDisponiveis();
      return;
    }

    let total = 0;
    const nomesParaSalvar = [];

    for (const [id, nomeServico] of escolhidos) {
      if (id === "resumo-lavagem-completa") {
        const tipoCarro = normalizar(seletorCarro.value);
        const precoCarro = {
          sedan: 30,
          suv: 40,
          carrinha: 50,
        }[tipoCarro];

        if (precoCarro == null) {
          alert("Selecione um tipo de carro válido.");
          return;
        }

        total += precoCarro;

        nomesParaSalvar.push(
          `${nomeServico} - ${seletorCarro.selectedOptions[0].textContent.trim()}`,
        );
      } else {
        const preco = precosServicos.get(normalizar(nomeServico));

        if (preco == null) {
          alert(
            `Não encontrei o preço de "${nomeServico}" na tabela servicos do Supabase.`,
          );
          return;
        }

        total += preco;
        nomesParaSalvar.push(nomeServico);
      }
    }

    // Soma o extra uma única vez, fora do ciclo dos serviços.
    if (peloAnimal?.checked) {
      const adicional = precosServicos.get(normalizar("Pelo de animal")) ?? 10;
      total += adicional;
      nomesParaSalvar.push(`Pelo de animal`);
    }

    const payload = {
      "nome-cliente": nome,
      telefone,
      "dia-marcado": dia,
      "hora-marcada": hora,
      serviços: nomesParaSalvar.join(", "),
      "valor-total": Number(total.toFixed(2)),
      status: "pendente",
    };

    const botaoEnviar = form.querySelector('[type="submit"]');
    if (botaoEnviar) botaoEnviar.disabled = true;

    const { error } = await supabaseClient.from("marcacoes").insert([payload]);

    if (botaoEnviar) botaoEnviar.disabled = false;

    if (error) {
      console.error("Erro ao guardar marcação:", error);
      alert(`Não foi possível guardar a marcação: ${error.message}`);
      return;
    }

    guardarCliente({ nome, telefone });
    alert("Marcação realizada com sucesso!");

    form.reset();
    campoData.min = dataLocalISO(new Date());

    servicosDaPagina.forEach(([id]) => {
      const resumo = document.getElementById(id);
      if (resumo) resumo.style.display = "none";
    });

    limparHoraSelecionada();

    if (textoData) textoData.textContent = "Data:";
    if (textoHora) textoHora.textContent = "Hora:";

    atualizarPrecoLavagem();
    atualizarResumoPreco();
    limparListaCliente();
  });

  iniciarCancelamentoCliente();
  atualizarPrecoLavagem();
  atualizarResumoPreco();

  async function carregarPrecos() {
    const { data, error } = await supabaseClient
      .from("servicos")
      .select("nome, preco")
      .eq("ativo", true);

    if (error) {
      console.error("Erro ao carregar preços dos serviços:", error);
      return;
    }

    precosServicos = new Map(
      (data || []).map((servico) => [
        normalizar(servico.nome),
        Number(servico.preco),
      ]),
    );
  }

  function atualizarPrecoLavagem() {
    const campoPreco = document.getElementById("preco-lavagem");
    if (!campoPreco || !seletorCarro) return;

    const preco = {
      sedan: 30,
      suv: 40,
      carrinha: 50,
    }[normalizar(seletorCarro.value)];

    campoPreco.textContent =
      preco == null ? "Selecione o tipo de carro" : `Preço: ${preco} €`;
  }

  function atualizarResumoPreco() {
    const campoTotal = document.getElementById("total-marcacao");
    if (!campoTotal) return;

    let soma = 0;

    servicosDaPagina.forEach(([id, nomeServico]) => {
      const resumo = document.getElementById(id);
      if (!resumo || getComputedStyle(resumo).display === "none") return;

      if (id === "resumo-lavagem-completa") {
        soma +=
          {
            sedan: 30,
            suv: 40,
            carrinha: 50,
          }[normalizar(seletorCarro?.value)] || 0;
      } else {
        soma += precosServicos.get(normalizar(nomeServico)) || 0;
      }
    });

    if (peloAnimal?.checked) {
      soma += precosServicos.get(normalizar("Pelo de animal")) ?? 10;
    }

    campoTotal.textContent = new Intl.NumberFormat("pt-PT", {
      style: "currency",
      currency: "EUR",
    }).format(soma);
  }

  async function consultarHorariosIndisponiveis(dia) {
    const { data, error } = await supabaseClient.rpc("horarios_indisponiveis", {
      data_escolhida: dia,
    });

    if (error) {
      console.error("Erro ao consultar horários/bloqueios:", error);
      alert("Não consegui confirmar os horários.");
      return null;
    }

    const linhas = data || [];

    return {
      diaBloqueado: linhas.some((item) => item.dia_bloqueado),
      horas: new Set(
        linhas
          .filter((item) => item.hora)
          .map((item) => String(item.hora).slice(0, 5)),
      ),
    };
  }

  async function atualizarHorariosDisponiveis() {
    const dia = campoData.value;
    if (!dia) return;

    const resultado = await consultarHorariosIndisponiveis(dia);
    if (!resultado) return;

    botoesHora.forEach((botao) => {
      const hora = botao.textContent.trim();
      const bloqueado = resultado.diaBloqueado || resultado.horas.has(hora);

      botao.disabled = bloqueado;
      botao.classList.toggle("horario-ocupado", bloqueado);

      if (bloqueado) {
        botao.classList.remove("hora-selecionada");
      }
    });

    if (resultado.diaBloqueado) {
      alert("A lavagem está fechada nessa data. Escolha outro dia.");
      campoData.value = "";
    }
  }

  function limparHoraSelecionada() {
    botoesHora.forEach((botao) => {
      botao.classList.remove("hora-selecionada", "horario-ocupado");
      botao.disabled = false;
    });

    if (textoHora) textoHora.textContent = "Hora:";
  }
}

function chaveCliente(telefone) {
  const numero = digitos(telefone);
  return numero ? `wd-cliente-${numero}` : "";
}

function guardarCliente(cliente) {
  const chave = chaveCliente(cliente.telefone);
  if (chave) localStorage.setItem(chave, JSON.stringify(cliente));
}

function restaurarCliente() {
  const telefone = document.getElementById("telefone")?.value || "";
  const chave = chaveCliente(telefone);
  if (!chave) return;

  const salvo = localStorage.getItem(chave);
  if (!salvo) return;

  try {
    const cliente = JSON.parse(salvo);
    const nome = document.getElementById("nome");

    if (nome && !nome.value) {
      nome.value = cliente.nome || "";
    }
  } catch (erro) {
    console.warn(
      "Não foi possível restaurar os dados locais do cliente.",
      erro,
    );
  }
}

function iniciarCancelamentoCliente() {
  const form = document.getElementById("form-consultar-marcacoes");
  const lista = document.getElementById("marcacoes-cliente-lista");
  if (!form || !lista) return;

  const campoTelefone = document.getElementById("telefone-consulta");
  if (!campoTelefone) return;

  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    const telefone = campoTelefone.value.trim();
    lista.textContent = "A procurar marcações…";

    const { data, error } = await supabaseClient.rpc(
      "buscar_marcacoes_cliente",
      { telefone_in: telefone },
    );

    if (error) {
      console.error("Erro ao procurar marcações do cliente:", error);
      lista.textContent = "Não foi possível consultar.";
      return;
    }

    renderizarMarcacoesCliente(data || [], telefone, lista);
  });
}

function renderizarMarcacoesCliente(marcacoes, telefone, lista) {
  lista.replaceChildren();

  if (!marcacoes.length) {
    lista.textContent =
      "Não encontrei marcações futuras pendentes com esse telefone.";
    return;
  }

  marcacoes.forEach((marcacao) => {
    const cartao = document.createElement("article");
    cartao.className = "marcacao-cliente-item";

    const data = new Date(`${marcacao.dia}T12:00:00`).toLocaleDateString(
      "pt-PT",
    );

    const detalhe = document.createElement("p");
    detalhe.textContent = `${data} às ${String(marcacao.hora).slice(0, 5)} — ${marcacao.servicos}`;

    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "botao-cancelar-cliente";
    botao.textContent = "Cancelar marcação";

    botao.addEventListener("click", async () => {
      if (!confirm("Quer mesmo cancelar esta marcação?")) return;

      botao.disabled = true;

      const { data: cancelada, error } = await supabaseClient.rpc(
        "cancelar_marcacao",
        {
          marcacao_id: marcacao.marcacao_id,
          telefone_in: telefone,
        },
      );

      if (error || !cancelada) {
        console.error("Erro ao cancelar marcação:", error);
        alert(
          error?.message ||
            "Não foi possível cancelar. Verifique os dados e tente novamente.",
        );
        botao.disabled = false;
        return;
      }

      await consultarNovamente();
    });

    cartao.append(detalhe, botao);
    lista.appendChild(cartao);
  });

  async function consultarNovamente() {
    const { data, error } = await supabaseClient.rpc(
      "buscar_marcacoes_cliente",
      { telefone_in: telefone },
    );

    if (error) {
      lista.textContent =
        "A marcação foi cancelada, mas não consegui atualizar a lista.";
      return;
    }

    renderizarMarcacoesCliente(data || [], telefone, lista);
  }
}

function limparListaCliente() {
  const lista = document.getElementById("marcacoes-cliente-lista");
  if (lista) lista.replaceChildren();
}
document.addEventListener("DOMContentLoaded", () => {
  const musica = document.getElementById("musica-site");
  const botao = document.getElementById("botao-musica");

  if (!musica || !botao) {
    console.error("Não encontrei o áudio ou o botão da música.");
    return;
  }

  musica.muted = true;

  botao.addEventListener("click", async () => {
    if (musica.paused) {
      musica.muted = false;

      try {
        await musica.play();
      } catch (erro) {
        console.error("Não foi possível tocar a música:", erro);
        return;
      }
    } else {
      musica.muted = !musica.muted;
    }

    botao.classList.toggle("esta-silenciada", musica.muted);
    botao.setAttribute("aria-pressed", String(musica.muted));
    botao.setAttribute(
      "aria-label",
      musica.muted ? "Ativar música" : "Silenciar música",
    );
  });
});
