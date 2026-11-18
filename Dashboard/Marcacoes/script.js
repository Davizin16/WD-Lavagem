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

async function iniciarPagina() {
  await carregarTodasMarcacoes();
}

async function carregarTodasMarcacoes() {
  const lista = document.getElementById("lista-proximas");

  if (!lista) {
    console.error('Não encontrei o elemento com id="lista-proximas".');
    return;
  }

  lista.textContent = "A carregar marcações...";

  const { data: marcacoes, error } = await supabaseClient
    .from("marcacoes")
    .select("*")
    .order("dia-marcado", { ascending: false })
    .order("hora-marcada", { ascending: false });

  if (error) {
    console.error("Erro ao carregar marcações:", error);
    lista.textContent = `Não foi possível carregar as marcações: ${error.message}`;
    return;
  }

  mostrarTodasMarcacoes(marcacoes ?? []);
}

function mostrarTodasMarcacoes(marcacoes) {
  const lista = document.getElementById("lista-proximas");

  if (!lista) return;

  if (marcacoes.length === 0) {
    lista.textContent = "Ainda não há marcações.";
    return;
  }

  const tabela = document.createElement("table");
  tabela.className = "tabela-marcacoes";

  const cabecalho = document.createElement("thead");
  cabecalho.innerHTML = `
    <tr>
      <th>Cliente</th>
      <th>Telefone</th>
      <th>Serviço</th>
      <th>Data</th>
      <th>Hora</th>
      <th>Estado</th>
    </tr>
  `;

  const corpo = document.createElement("tbody");

  marcacoes.forEach((marcacao) => {
    const linha = document.createElement("tr");

    const dataOriginal = obterData(marcacao);
    const dataFormatada = dataOriginal
      ? new Date(`${dataOriginal}T12:00:00`).toLocaleDateString("pt-PT")
      : "—";

    const estadoOriginal = String(marcacao.status || "Pendente");
    const estadoNormalizado = normalizar(estadoOriginal);

    let classeEstado = "Pendente";

    if (estadoNormalizado.includes("conclu")) {
      classeEstado = "Concluido";
    } else if (estadoNormalizado.includes("cancel")) {
      classeEstado = "cancelado";
    }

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
    const grupoEstado = document.createElement("span");
    const etiquetaEstado = document.createElement("span");

    grupoEstado.className = "estado-acoes";
    etiquetaEstado.className = `estado estado-${classeEstado}`;
    etiquetaEstado.textContent = estadoOriginal;

    grupoEstado.appendChild(etiquetaEstado);

    const podeConcluir =
      !estadoNormalizado.includes("conclu") &&
      !estadoNormalizado.includes("cancel");

    if (podeConcluir && marcacao.id != null) {
      const botaoConcluir = document.createElement("button");

      botaoConcluir.type = "button";
      botaoConcluir.className = "btn-concluir";
      botaoConcluir.title = "Concluir serviço";
      botaoConcluir.setAttribute("aria-label", "Concluir serviço");
      botaoConcluir.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" d="m9 16.17-3.88-3.88L3.71 13.7 9 19l12-12-1.41-1.41z"/>
        </svg>
      `;

      botaoConcluir.addEventListener("click", async () => {
        botaoConcluir.disabled = true;

        const { error } = await supabaseClient
          .from("marcacoes")
          .update({ status: "concluido" })
          .eq("id", marcacao.id);

        if (error) {
          console.error("Erro ao concluir a marcação:", error);
          alert(`Não foi possível atualizar: ${error.message}`);
          botaoConcluir.disabled = false;
          return;
        }

        await carregarTodasMarcacoes();
      });

      grupoEstado.appendChild(botaoConcluir);
    }

    celulaEstado.appendChild(grupoEstado);
    linha.appendChild(celulaEstado);
    corpo.appendChild(linha);
  });

  tabela.append(cabecalho, corpo);
  lista.replaceChildren(tabela);
}
