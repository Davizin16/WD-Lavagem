document.addEventListener("DOMContentLoaded", iniciarCalendario);

let mesExibido = new Date();
let dataSelecionada = dataISO(new Date());
let marcacoesDoMes = [];

const nomesMeses = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function dataISO(data) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

function normalizar(texto = "") {
  return String(texto)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function obterEstado(marcacao) {
  return normalizar(marcacao.status || "pendente");
}

function tipoEstado(marcacao) {
  const estado = obterEstado(marcacao);

  if (estado.includes("conclu")) return "concluido";
  if (estado.includes("cancel")) return "cancelado";
  return "pendente";
}

function obterData(marcacao) {
  return marcacao["dia-marcado"] || "";
}

function obterHora(marcacao) {
  return String(marcacao["hora-marcada"] || "").slice(0, 5) || "—";
}

function obterNome(marcacao) {
  return marcacao["nome-cliente"] || "Cliente sem nome";
}

function obterTelefone(marcacao) {
  return marcacao.telefone || "—";
}

function obterServicos(marcacao) {
  const valor = marcacao["serviços"] ?? marcacao.servicos;

  if (Array.isArray(valor)) return valor.join(", ");
  return valor || "Serviço não indicado";
}

function obterValor(marcacao) {
  const valor =
    marcacao["valor-total"] ?? marcacao.valor_total ?? marcacao.valor ?? 0;

  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : 0;
}

async function iniciarCalendario() {
  const { data: sessao, error: erroSessao } =
    await supabaseClient.auth.getSession();
  if (erroSessao || !sessao.session) {
    window.location.replace("../Visao-Geral/index.html");
    return;
  }

  document.getElementById("mes-anterior")?.addEventListener("click", () => {
    mesExibido = new Date(
      mesExibido.getFullYear(),
      mesExibido.getMonth() - 1,
      1,
    );
    carregarMes();
  });

  document.getElementById("mes-seguinte")?.addEventListener("click", () => {
    mesExibido = new Date(
      mesExibido.getFullYear(),
      mesExibido.getMonth() + 1,
      1,
    );
    carregarMes();
  });

  document.getElementById("botao-hoje")?.addEventListener("click", () => {
    const hoje = new Date();
    mesExibido = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    dataSelecionada = dataISO(hoje);
    carregarMes();
  });

  await carregarMes();
}

async function carregarMes() {
  const inicio = new Date(mesExibido.getFullYear(), mesExibido.getMonth(), 1);
  const fim = new Date(mesExibido.getFullYear(), mesExibido.getMonth() + 1, 1);

  const inicioISO = dataISO(inicio);
  const fimISO = dataISO(fim);

  document.getElementById("mes-atual").textContent =
    `${nomesMeses[mesExibido.getMonth()]} ${mesExibido.getFullYear()}`;

  document.getElementById("lista-dia").innerHTML =
    '<p class="mensagem-vazia">A carregar marcações…</p>';

  const { data, error } = await supabaseClient
    .from("marcacoes")
    .select("*")
    .gte("dia-marcado", inicioISO)
    .lt("dia-marcado", fimISO)
    .order("dia-marcado", { ascending: true })
    .order("hora-marcada", { ascending: true });

  if (error) {
    console.error("Erro ao carregar calendário:", error);
    mostrarErro(`Não foi possível carregar as marcações: ${error.message}`);
    return;
  }

  marcacoesDoMes = data || [];

  // Se o dia selecionado não pertence ao mês exibido, seleciona o primeiro dia do mês.
  if (!dataSelecionada.startsWith(inicioISO.slice(0, 7))) {
    dataSelecionada = inicioISO;
  }

  atualizarResumo();
  desenharCalendario();
  mostrarMarcacoesDoDia();
}

function atualizarResumo() {
  const concluidas = marcacoesDoMes.filter(
    (marcacao) => tipoEstado(marcacao) === "concluido",
  );

  const faturamento = concluidas.reduce(
    (soma, marcacao) => soma + obterValor(marcacao),
    0,
  );

  document.getElementById("total-marcacoes").textContent = String(
    marcacoesDoMes.length,
  );

  document.getElementById("total-concluidas").textContent = String(
    concluidas.length,
  );

  document.getElementById("faturamento-mes").textContent =
    new Intl.NumberFormat("pt-PT", {
      style: "currency",
      currency: "EUR",
    }).format(faturamento);
}

function desenharCalendario() {
  const grade = document.getElementById("calendario-grade");
  grade.replaceChildren();

  const diasSemana = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

  diasSemana.forEach((dia) => {
    const cabecalho = document.createElement("div");
    cabecalho.className = "dia-semana";
    cabecalho.textContent = dia;
    grade.appendChild(cabecalho);
  });

  const ano = mesExibido.getFullYear();
  const mes = mesExibido.getMonth();
  const primeiroDia = new Date(ano, mes, 1);
  const totalDias = new Date(ano, mes + 1, 0).getDate();

  // Converte domingo (0) para o fim da semana (6), para começar na segunda.
  const deslocamento = (primeiroDia.getDay() + 6) % 7;
  const hoje = dataISO(new Date());

  for (let i = 0; i < deslocamento; i += 1) {
    const vazio = document.createElement("div");
    vazio.className = "celula-vazia";
    grade.appendChild(vazio);
  }

  for (let numeroDia = 1; numeroDia <= totalDias; numeroDia += 1) {
    const data = dataISO(new Date(ano, mes, numeroDia));
    const doDia = marcacoesDoMes.filter(
      (marcacao) => obterData(marcacao) === data,
    );

    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "dia-calendario";
    botao.setAttribute("aria-label", `${numeroDia}, ${doDia.length} marcações`);

    if (data === hoje) botao.classList.add("hoje");
    if (data === dataSelecionada) botao.classList.add("selecionado");

    const numero = document.createElement("span");
    numero.className = "numero-dia";
    numero.textContent = String(numeroDia);
    botao.appendChild(numero);

    if (doDia.length > 0) {
      const quantidade = document.createElement("span");
      quantidade.className = "contador-marcacoes";
      quantidade.textContent = `${doDia.length} ${doDia.length === 1 ? "marcação" : "marcações"}`;
      botao.appendChild(quantidade);

      const indicadores = document.createElement("span");
      indicadores.className = "indicadores";

      const tipos = [...new Set(doDia.map(tipoEstado))];
      tipos.forEach((tipo) => {
        const ponto = document.createElement("i");
        ponto.className = tipo;
        indicadores.appendChild(ponto);
      });

      botao.appendChild(indicadores);
    }

    botao.addEventListener("click", () => {
      dataSelecionada = data;
      desenharCalendario();
      mostrarMarcacoesDoDia();
    });

    grade.appendChild(botao);
  }
}

function mostrarMarcacoesDoDia() {
  const titulo = document.getElementById("dia-selecionado");
  const contador = document.getElementById("quantidade-dia");
  const lista = document.getElementById("lista-dia");

  const dataLegivel = new Date(
    `${dataSelecionada}T12:00:00`,
  ).toLocaleDateString("pt-PT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  titulo.textContent =
    dataLegivel.charAt(0).toUpperCase() + dataLegivel.slice(1);

  const doDia = marcacoesDoMes
    .filter((marcacao) => obterData(marcacao) === dataSelecionada)
    .sort((a, b) => obterHora(a).localeCompare(obterHora(b)));

  const receitaDia = doDia
    .filter((marcacao) => tipoEstado(marcacao) === "concluido")
    .reduce((total, marcacao) => total + obterValor(marcacao), 0);

  const campoReceitaDia = document.getElementById("faturamento-dia");
  if (campoReceitaDia) {
    campoReceitaDia.textContent = new Intl.NumberFormat("pt-PT", {
      style: "currency",
      currency: "EUR",
    }).format(receitaDia);
  }

  contador.textContent = `${doDia.length} ${doDia.length === 1 ? "marcação" : "marcações"}`;

  if (doDia.length === 0) {
    lista.innerHTML =
      '<p class="mensagem-vazia">Não há marcações neste dia.</p>';
    return;
  }

  lista.replaceChildren();

  doDia.forEach((marcacao) => {
    const linha = document.createElement("article");
    linha.className = "marcacao-dia";

    const hora = document.createElement("div");
    hora.className = "hora-marcacao";
    hora.textContent = obterHora(marcacao);

    const detalhes = document.createElement("div");

    const nome = document.createElement("p");
    nome.className = "nome-marcacao";
    nome.textContent = obterNome(marcacao);

    const servico = document.createElement("p");
    servico.className = "detalhe-marcacao";
    servico.textContent = obterServicos(marcacao);

    const telefone = document.createElement("p");
    telefone.className = "detalhe-marcacao";
    telefone.textContent = `Telefone: ${obterTelefone(marcacao)}`;

    const valor = document.createElement("p");
    valor.className = "detalhe-marcacao valor-marcacao";
    valor.textContent =
      "Valor: " +
      new Intl.NumberFormat("pt-PT", {
        style: "currency",
        currency: "EUR",
      }).format(obterValor(marcacao));

    detalhes.append(nome, servico, telefone, valor);

    const estado = document.createElement("span");
    estado.className = `etiqueta-estado ${tipoEstado(marcacao)}`;
    estado.textContent = marcacao["cancelado-pelo-cliente"]
      ? "Cancelado pelo cliente"
      : marcacao.status || "pendente";

    linha.append(hora, detalhes, estado);
    lista.appendChild(linha);
  });
}

function mostrarErro(mensagem) {
  const lista = document.getElementById("lista-dia");
  if (lista) {
    lista.innerHTML = "";
    const erro = document.createElement("p");
    erro.className = "erro";
    erro.textContent = mensagem;
    lista.appendChild(erro);
  }
}
