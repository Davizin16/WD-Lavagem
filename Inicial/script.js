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
