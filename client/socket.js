// Toca do Coelho — conexão com o servidor (mesmo endereço da página:
// funciona em localhost e no deploy, sem precisar trocar nada).

const TocaSocket = {
  ws: null,
  send(msg) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  },
  connect() {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    this.ws = new WebSocket(proto + "//" + window.location.host);
    this.ws.onopen = () => console.log("Conectado ao servidor da Toca do Coelho");
    this.ws.onmessage = (event) => {
      let data;
      try { data = JSON.parse(event.data); } catch { return; }
      if (typeof handleServerMessage === "function") handleServerMessage(data);
    };
    this.ws.onclose = () => {
      if (typeof toast === "function") toast("Conexão com o servidor caiu. Recarregue a página para entrar de novo.");
    };
  },
};
