document.addEventListener("DOMContentLoaded", iniciarPagina);

function normalizar(texto = "") {
  return String(texto)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function obterData(marcacao) {
  return marcacao["dia-marcado"] ?? "";
}

function obterHora(marcacao) {
  return marcacao["hora-marcada"] ?? "";
}

function obterNome(marcacao) {
  return marcacao["nome-cliente"] ?? "Cliente sem nome";
}

function obterTelefone(marcacao) {
  return marcacao.telefone ?? "—";
}

function obterServicos(marcacao) {
  const servicos = marcacao["serviços"] ?? marcacao.servicos;

  if (Array.isArray(servicos)) {
    return servicos.join(", ");
  }

  return servicos || "—";
}

function formatarEuro(valor) {
  return new Intl.NumberFormat("pt-PT", {
    style: "currency",
    currency: "EUR",
  }).format(Number(valor) || 0);
}

let todasMarcacoes = [];

async function iniciarPagina() {
  const { data: sessao, error: erroSessao } =
    await supabaseClient.auth.getSession();

  if (erroSessao || !sessao.session) {
    window.location.replace("../Visao-Geral/index.html");
    return;
  }

  const filtro = document.getElementById("filtro");

  filtro?.addEventListener("change", () => {
    mostrarTodasMarcacoes(todasMarcacoes);
  });

  await carregarTodasMarcacoes();
}

async function carregarTodasMarcacoes() {
  const lista = document.getElementById("lista-proximas");

  if (!lista) {
    console.error('Não encontrei o elemento com id="lista-proximas".');
    return;
  }

  lista.textContent = "A carregar marcações...";

  const { data, error } = await supabaseClient
    .from("marcacoes")
    .select("*")
    .order("dia-marcado", { ascending: false })
    .order("hora-marcada", { ascending: false });

  if (error) {
    console.error("Erro ao carregar marcações:", error);
    lista.textContent = `Não foi possível carregar as marcações: ${error.message}`;
    return;
  }

  todasMarcacoes = data ?? [];
  mostrarTodasMarcacoes(todasMarcacoes);
}

function mostrarTodasMarcacoes(marcacoes) {
  const lista = document.getElementById("lista-proximas");
  if (!lista) return;

  const hojeISO = dataLocalISO(new Date());
  const filtro = document.getElementById("filtro")?.value ?? "todas";

  const atuais = marcacoes.filter((marcacao) => {
    const data = obterData(marcacao);
    return data && data >= hojeISO;
  });

  const filtradas = atuais.filter((marcacao) => {
    const estado = normalizar(marcacao.status || "pendente");

    if (filtro === "todas") return true;
    if (filtro === "pendente") {
      return !estado.includes("conclu") && !estado.includes("cancel");
    }
    if (filtro === "concluido") return estado.includes("conclu");
    if (filtro === "cancelado") return estado.includes("cancel");

    return true;
  });

  if (filtradas.length === 0) {
    lista.textContent = "Não há marcações para este filtro.";
    return;
  }

  const tabela = document.createElement("table");
  tabela.className = "tabela-marcacoes";
  tabela.innerHTML = `
    <thead>
      <tr>
        <th>Valor</th>
        <th>Cliente</th>
        <th>Telefone</th>
        <th>Serviço</th>
        <th>Data</th>
        <th>Hora</th>
        <th>Estado</th>
      </tr>
    </thead>
    <tbody></tbody>
  `;

  const corpo = tabela.querySelector("tbody");

  filtradas.forEach((marcacao) => {
    const linha = document.createElement("tr");
    const dataOriginal = obterData(marcacao);

    const dataFormatada = dataOriginal
      ? new Date(`${dataOriginal}T12:00:00`).toLocaleDateString("pt-PT")
      : "—";

    const estadoOriginal = marcacao["cancelado-pelo-cliente"]
      ? "Cancelado"
      : String(marcacao.status || "Pendente");

    const estadoNormalizado = normalizar(estadoOriginal);
    let classeEstado = "Pendente";

    if (estadoNormalizado.includes("conclu")) {
      classeEstado = "Concluido";
    } else if (estadoNormalizado.includes("cancel")) {
      classeEstado = "cancelado";
    }

    // Esta chamada cria o valor e o botão Editar na mesma célula.
    linha.appendChild(criarCelulaValor(marcacao));

    const valores = [
      obterNome(marcacao),
      obterTelefone(marcacao),
      obterServicos(marcacao),
      dataFormatada,
      String(obterHora(marcacao) || "—").slice(0, 5),
    ];

    valores.forEach((valor) => {
      const celula = document.createElement("td");
      celula.textContent = String(valor);
      linha.appendChild(celula);
    });

    const celulaEstado = document.createElement("td");
    const etiquetaEstado = document.createElement("span");

    etiquetaEstado.className = `estado estado-${classeEstado}`;
    etiquetaEstado.textContent = estadoOriginal;

    celulaEstado.appendChild(etiquetaEstado);
    linha.appendChild(celulaEstado);
    corpo.appendChild(linha);
  });

  lista.replaceChildren(tabela);
}

function criarCelulaValor(marcacao) {
  const celula = document.createElement("td");
  const grupo = document.createElement("div");
  grupo.className = "editor-valor";
  celula.appendChild(grupo);

  function mostrarValor() {
    grupo.replaceChildren();

    const textoValor = document.createElement("span");
    textoValor.className = "valor-montante";
    textoValor.textContent = formatarEuro(marcacao["valor-total"]);

    const botaoEditar = document.createElement("button");
    botaoEditar.type = "button";
    botaoEditar.className = "botao-editar-valor";
    botaoEditar.textContent = "Editar";
    botaoEditar.addEventListener("click", editarValor);

    grupo.append(textoValor, botaoEditar);
  }

  function editarValor() {
    grupo.replaceChildren();

    const campo = document.createElement("input");
    campo.type = "number";
    campo.min = "0";
    campo.step = "0.01";
    campo.value = Number(marcacao["valor-total"] ?? 0).toFixed(2);
    campo.className = "campo-editar-valor";
    campo.setAttribute("aria-label", "Novo valor da marcação");

    const botaoGuardar = document.createElement("button");
    botaoGuardar.type = "button";
    botaoGuardar.className = "botao-guardar-valor";
    botaoGuardar.textContent = "Guardar";

    const botaoCancelar = document.createElement("button");
    botaoCancelar.type = "button";
    botaoCancelar.className = "botao-cancelar-edicao";
    botaoCancelar.textContent = "Cancelar";
    botaoCancelar.addEventListener("click", mostrarValor);

    botaoGuardar.addEventListener("click", async () => {
      const novoValor = Number(campo.value);

      if (!Number.isFinite(novoValor) || novoValor < 0) {
        alert("Insere um valor válido.");
        return;
      }

      if (marcacao.id == null) {
        alert("Esta marcação não tem um ID para atualizar.");
        console.error("Marcação sem ID:", marcacao);
        return;
      }

      botaoGuardar.disabled = true;

      const { data, error } = await supabaseClient
        .from("marcacoes")
        .update({ "valor-total": Number(novoValor.toFixed(2)) })
        .eq("id", marcacao.id)
        .select("id")
        .single();

      if (error || !data) {
        console.error("Erro ao atualizar o valor:", error);
        alert(
          `Não foi possível guardar o valor: ${
            error?.message || "nenhuma marcação foi atualizada"
          }`,
        );
        botaoGuardar.disabled = false;
        return;
      }

      marcacao["valor-total"] = Number(novoValor.toFixed(2));
      mostrarValor();
    });

    grupo.append(campo, botaoGuardar, botaoCancelar);
    campo.focus();
  }

  mostrarValor();
  return celula;
}

function dataLocalISO(data) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}
