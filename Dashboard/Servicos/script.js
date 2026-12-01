document.addEventListener("DOMContentLoaded", iniciarGestaoAgenda);

const horariosDeAtendimento = [
  "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
  "12:00", "12:30", "14:00", "14:30", "15:00", "15:30",
  "16:00", "16:30", "17:00", "17:30", "18:00", "18:30",
];

function dataISOlocal(data) {
  return data.getFullYear() + "-" + String(data.getMonth() + 1).padStart(2, "0") + "-" + String(data.getDate()).padStart(2, "0");
}

async function iniciarGestaoAgenda() {
  const { data, error } = await supabaseClient.auth.getSession();
  if (error || !data.session) {
    window.location.replace("../Visao-Geral/index.html");
    return;
  }

  const user = data.session.user;
  const form = document.getElementById("form-bloqueio");
  const dataInput = document.getElementById("dia-bloqueio");
  const diaInteiro = document.getElementById("dia-inteiro");
  const horaInput = document.getElementById("hora-bloqueio");
  const mensagem = document.getElementById("mensagem-bloqueio");

  dataInput.min = dataISOlocal(new Date());
  atualizarCampoHora();
  diaInteiro.addEventListener("change", atualizarCampoHora);
  document.getElementById("atualizar-bloqueios").addEventListener("click", carregarBloqueios);

  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    mensagem.textContent = "";

    const dia = dataInput.value;
    const hora = diaInteiro.checked ? null : horaInput.value;
    const motivo = document.getElementById("motivo-bloqueio").value.trim();

    if (!dia || (!diaInteiro.checked && !hora)) {
      mensagem.textContent = "Escolha a data e o horário, ou selecione bloquear o dia inteiro.";
      return;
    }

    if (dia < dataISOlocal(new Date())) {
      mensagem.textContent = "Só pode bloquear hoje ou uma data futura.";
      return;
    }

    const botao = document.getElementById("guardar-bloqueio");
    botao.disabled = true;

    const { error: erroInsert } = await supabaseClient
      .from("bloqueios_agenda")
      .insert({ dia, hora, motivo, criado_por: user.id });

    botao.disabled = false;
    if (erroInsert) {
      console.error("Erro ao criar bloqueio:", erroInsert);
      mensagem.textContent = erroInsert.code === "23505"
        ? "Esse dia ou horário já está bloqueado."
        : "Não foi possível guardar o bloqueio: " + erroInsert.message;
      return;
    }

    form.reset();
    dataInput.min = dataISOlocal(new Date());
    atualizarCampoHora();
    mensagem.textContent = "Bloqueio guardado. O horário já fica indisponível para novas marcações.";
    await carregarBloqueios();
  });

  await carregarBloqueios();

  function atualizarCampoHora() {
    horaInput.disabled = diaInteiro.checked;
    horaInput.required = !diaInteiro.checked;
    if (diaInteiro.checked) horaInput.value = "";
  }

  async function carregarBloqueios() {
    const lista = document.getElementById("lista-bloqueios");
    lista.textContent = "A carregar…";

    const { data: bloqueios, error: erroSelect } = await supabaseClient
      .from("bloqueios_agenda")
      .select("id, dia, hora, motivo")
      .gte("dia", dataISOlocal(new Date()))
      .order("dia", { ascending: true })
      .order("hora", { ascending: true });

    if (erroSelect) {
      console.error("Erro ao carregar bloqueios:", erroSelect);
      lista.textContent = "Não foi possível carregar: " + erroSelect.message;
      return;
    }

    lista.replaceChildren();
    if (!bloqueios?.length) {
      lista.textContent = "Não há bloqueios futuros.";
      return;
    }

    bloqueios.forEach((bloqueio) => {
      const linha = document.createElement("article");
      linha.className = "linha-bloqueio";

      const info = document.createElement("div");
      info.className = "info-bloqueio";

      const titulo = document.createElement("strong");
      const dataLegivel = new Date(bloqueio.dia + "T12:00:00").toLocaleDateString("pt-PT");
      titulo.textContent = dataLegivel + (bloqueio.hora ? " · " + String(bloqueio.hora).slice(0, 5) : " · Dia inteiro");

      const motivo = document.createElement("span");
      motivo.textContent = bloqueio.motivo || "Sem motivo indicado";
      info.append(titulo, motivo);

      const apagar = document.createElement("button");
      apagar.type = "button";
      apagar.className = "apagar-bloqueio";
      apagar.textContent = "Remover bloqueio";
      apagar.addEventListener("click", async () => {
        if (!confirm("Remover este bloqueio? O horário voltará a ficar disponível.")) return;
        apagar.disabled = true;

        const { error: erroDelete } = await supabaseClient
          .from("bloqueios_agenda")
          .delete()
          .eq("id", bloqueio.id);

        if (erroDelete) {
          console.error("Erro ao remover bloqueio:", erroDelete);
          mensagem.textContent = "Não foi possível remover: " + erroDelete.message;
          apagar.disabled = false;
          return;
        }
        await carregarBloqueios();
      });

      linha.append(info, apagar);
      lista.appendChild(linha);
    });
  }
}
