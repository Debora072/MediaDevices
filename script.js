// ===== Elementos da página =====
const video = document.getElementById("video");
const vazio = document.getElementById("vazio");
const statusEl = document.getElementById("status");
const listaCameras = document.getElementById("listaCameras");
const listaDispositivos = document.getElementById("dispositivos");
const registro = document.getElementById("registro");
const nivel = document.getElementById("nivel");
const btnCamera = document.getElementById("btnCamera");
const btnMicrofone = document.getElementById("btnMicrofone");
const btnFoto = document.getElementById("btnFoto");
const btnDesligar = document.getElementById("btnDesligar");

// ===== Estado =====
let stream = null;        // fluxo de mídia atual (MediaStream)
let audioCtx = null;      // usado só para medir o nível do microfone
let animacao = null;

// ===== Funções de apoio =====
function mostrarStatus(texto, tipo = "") {
  statusEl.textContent = texto;
  statusEl.className = "status " + tipo;
}

function log(texto) {
  const item = document.createElement("li");
  item.textContent = new Date().toLocaleTimeString("pt-BR") + " - " + texto;
  registro.prepend(item);
}

// ===== 1. getUserMedia(): pede permissão e liga os dispositivos =====
async function ligar(constraints, descricao) {
  desligar(false); // encerra qualquer fluxo anterior

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    mostrarStatus("Seu navegador não suporta a MediaDevices API (ou a página não está em HTTPS/localhost).", "erro");
    return;
  }

  try {
    log("Pedindo permissão: " + descricao);
    mostrarStatus("Aguardando você responder ao pedido do navegador...", "aviso");

    // O navegador mostra o pop-up aqui e a Promise fica pendente até o usuário decidir
    stream = await navigator.mediaDevices.getUserMedia(constraints);

    // Usuário PERMITIU: a Promise resolveu com o MediaStream
    log("Permissão concedida.");
    mostrarStatus("Acesso permitido! " + descricao + " ligado.", "ok");

    video.srcObject = stream;
    vazio.hidden = constraints.video ? true : false;
    if (!constraints.video) vazio.textContent = "Microfone ligado (sem imagem)";

    btnFoto.disabled = !constraints.video;
    btnDesligar.disabled = false;

    if (constraints.audio) medirMicrofone();
    await listarDispositivos();
  } catch (erro) {
    tratarErro(erro);
  }
}

// ===== Tratamento dos erros (usuário bloqueou, não há dispositivo etc.) =====
function tratarErro(erro) {
  log("Erro: " + erro.name);

  if (erro.name === "NotAllowedError") {
    mostrarStatus("Acesso bloqueado. Libere a câmera/microfone no cadeado da barra de endereço e tente de novo.", "erro");
  } else if (erro.name === "NotFoundError") {
    mostrarStatus("Nenhuma câmera ou microfone foi encontrado neste computador.", "erro");
  } else if (erro.name === "NotReadableError") {
    mostrarStatus("O dispositivo está sendo usado por outro programa. Feche-o e tente de novo.", "erro");
  } else if (erro.name === "OverconstrainedError") {
    mostrarStatus("A câmera escolhida não atende às configurações pedidas.", "erro");
  } else {
    mostrarStatus("Erro inesperado: " + erro.message, "erro");
  }
}

// ===== 2. enumerateDevices(): lista câmeras, microfones e saídas de áudio =====
async function listarDispositivos() {
  const dispositivos = await navigator.mediaDevices.enumerateDevices();
  const nomes = { videoinput: "Câmera", audioinput: "Microfone", audiooutput: "Saída de áudio" };

  listaDispositivos.innerHTML = "";
  listaCameras.innerHTML = "";

  dispositivos.forEach((d, i) => {
    const nome = d.label || "(nome oculto até permitir)";

    const item = document.createElement("li");
    item.textContent = (nomes[d.kind] || d.kind) + ": " + nome;
    listaDispositivos.appendChild(item);

    if (d.kind === "videoinput") {
      const opcao = document.createElement("option");
      opcao.value = d.deviceId;
      opcao.textContent = d.label || "Câmera " + (i + 1);
      listaCameras.appendChild(opcao);
    }
  });

  // Marca no select a câmera que está realmente em uso
  const trilha = stream && stream.getVideoTracks()[0];
  if (trilha) {
    const id = trilha.getSettings().deviceId;
    if (id) listaCameras.value = id;
  }

  listaCameras.disabled = listaCameras.options.length === 0;
  log(dispositivos.length + " dispositivo(s) encontrado(s).");
}

// ===== Trocar de câmera =====
listaCameras.addEventListener("change", () => {
  ligar(
    { video: { deviceId: { exact: listaCameras.value } }, audio: true },
    "Câmera selecionada"
  );
});

// ===== Medidor de volume do microfone (Web Audio) =====
function medirMicrofone() {
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const fonte = audioCtx.createMediaStreamSource(stream);
  const analisador = audioCtx.createAnalyser();
  analisador.fftSize = 256;
  fonte.connect(analisador);

  const dados = new Uint8Array(analisador.frequencyBinCount);

  function atualizar() {
    analisador.getByteFrequencyData(dados);
    const media = dados.reduce((soma, v) => soma + v, 0) / dados.length;
    nivel.value = Math.min(100, media * 1.5);
    animacao = requestAnimationFrame(atualizar);
  }
  atualizar();
}

// ===== Tirar foto =====
function tirarFoto() {
  const canvas = document.getElementById("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext("2d").drawImage(video, 0, 0);

  document.getElementById("baixarFoto").href = canvas.toDataURL("image/png");
  document.getElementById("blocoFoto").hidden = false;
  log("Foto capturada.");
}

// ===== Desligar: para as trilhas (a luz da câmera apaga) =====
function desligar(avisar = true) {
  if (stream) {
    stream.getTracks().forEach((trilha) => trilha.stop());
    stream = null;
  }
  if (animacao) cancelAnimationFrame(animacao);
  if (audioCtx) { audioCtx.close(); audioCtx = null; }

  video.srcObject = null;
  nivel.value = 0;
  vazio.hidden = false;
  vazio.textContent = "Nenhuma câmera ligada";
  btnFoto.disabled = true;
  btnDesligar.disabled = true;

  if (avisar) {
    mostrarStatus("Tudo desligado.");
    log("Dispositivos desligados.");
  }
}

// ===== Eventos dos botões =====
btnCamera.addEventListener("click", () =>
  ligar({ video: true, audio: true }, "Câmera e microfone"));

btnMicrofone.addEventListener("click", () =>
  ligar({ video: false, audio: true }, "Microfone"));

btnFoto.addEventListener("click", tirarFoto);
btnDesligar.addEventListener("click", () => desligar(true));

// Atualiza a lista quando alguém conecta ou desconecta um fone/webcam
if (navigator.mediaDevices) {
  navigator.mediaDevices.addEventListener("devicechange", () => {
    log("Mudança de dispositivos detectada.");
    listarDispositivos();
  });
}