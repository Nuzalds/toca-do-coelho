// Toca do Coelho — catálogo de personalização e itens do xamã.
// Tudo é pago SÓ com cenouras (a moeda do jogo, ganha jogando).
// Nada de dinheiro de verdade.
// Preço 0 = grátis (padrão). Itens comprados ficam com o jogador na sessão
// (e salvos no navegador dele). O servidor valida a compra: só deixa comprar
// se o jogador tiver cenouras suficientes.

const FUR_COLORS = [
  { id: "branco", name: "Branco", price: 0, color: "#f5f0e6" },
  { id: "marrom", name: "Marrom", price: 0, color: "#a67c52" },
  { id: "cinza", name: "Cinza", price: 2, color: "#9a9a9a" },
  { id: "caramelo", name: "Caramelo", price: 2, color: "#d9a066" },
  { id: "preto", name: "Preto", price: 3, color: "#3a3a3a" },
  { id: "rosa", name: "Rosa", price: 4, color: "#f4a7b9" },
  { id: "dourado", name: "Dourado", price: 6, color: "#e8b64c" },
];

const HAIR_STYLES = [
  { id: "nenhum", name: "Sem cabelo", price: 0 },
  { id: "topete", name: "Topete", price: 2 },
  { id: "franja", name: "Franja", price: 2 },
  { id: "moicano", name: "Moicano", price: 3 },
  { id: "comprido", name: "Cabelo comprido", price: 3 },
  { id: "trancinhas", name: "Trancinhas", price: 4 },
];

const EYE_COLORS = [
  { id: "castanho", name: "Castanho", price: 0, color: "#5b3a1e" },
  { id: "azul", name: "Azul", price: 2, color: "#3a86ff" },
  { id: "verde", name: "Verde", price: 2, color: "#2d9d5f" },
  { id: "ambar", name: "Âmbar", price: 3, color: "#e07b00" },
  { id: "violeta", name: "Violeta", price: 3, color: "#7b2fbe" },
];

const EAR_SHAPES = [
  { id: "compridas", name: "Orelhas compridas", price: 0 },
  { id: "caidas", name: "Orelhas caídas", price: 2 },
  { id: "curtinhas", name: "Orelhas curtinhas", price: 2 },
  { id: "dobrada", name: "Uma orelha dobrada", price: 3 },
];

const HATS = [
  { id: "nenhum", name: "Sem chapéu", price: 0 },
  { id: "festa", name: "Chapéu de Festa", price: 2 },
  { id: "palha", name: "Chapéu de Palha", price: 3 },
  { id: "bone", name: "Boné Vermelho", price: 4 },
  { id: "cartola", name: "Cartola", price: 5 },
  { id: "coroa", name: "Coroa Dourada", price: 10 },
  // Lacinhos (v8): no topo da cabeça, ao lado da orelha.
  { id: "laco-rosa", name: "Lacinho Rosa", price: 2 },
  { id: "laco-azul", name: "Lacinho Azul", price: 3 },
  { id: "laco-vermelho", name: "Lacinho Vermelho", price: 3 },
  // Auréola de anjo (v8): anel dourado flutuando sobre a cabeça.
  { id: "aureola", name: "Auréola de Anjo", price: 5 },
];

const CLOTHES = [
  { id: "nenhuma", name: "Sem roupinha", price: 0 },
  { id: "camiseta", name: "Camiseta Azul", price: 3 },
  // v8: o "Vestido Rosa" virou "Vestido de Festa" (mesmo id — quem já
  // tinha comprado continua com ele, só o visual e o nome melhoraram).
  { id: "vestido", name: "Vestido de Festa", price: 4 },
  { id: "casaco", name: "Casaco Verde", price: 5 },
  { id: "super", name: "Fantasia de Super-Coelho", price: 8 },
  // Roupas novas (v8).
  { id: "pijama", name: "Pijama Azul", price: 5 },
  { id: "abelha", name: "Fantasia de Abelha", price: 6 },
];

// Óculos (v8): categoria nova — veste SOBRE os olhos, não muda a cor
// deles. A cor dos olhos continua na categoria "eyes".
const GLASSES = [
  { id: "nenhum", name: "Sem óculos", price: 0 },
  { id: "redondos", name: "Óculos Redondos", price: 3 },
  { id: "sol", name: "Óculos de Sol", price: 4 },
  { id: "coracao", name: "Óculos de Coração", price: 5 },
];

const WINGS = [
  { id: "nenhuma", name: "Sem asas", price: 0 },
  { id: "brancas", name: "Asas Brancas", price: 6, fly: true },
  { id: "borboleta", name: "Asas de Borboleta", price: 8, fly: true },
];

// Itens do XAMÃ — não são comprados: só quem é o xamã da rodada pode usar.
// São ferramentas de ajuda/construção, não aparência.
const SHAMAN_ITEMS = [
  { id: "tabua", name: "Tábua", key: "1", desc: "Ponte sobre a lava ou plataforma para andar" },
  { id: "caixa", name: "Caixa", key: "2", desc: "Degrau para subir — empilhe 2 para chegar bem alto" },
  { id: "balao", name: "Balão", key: "3", desc: "Plataforma flutuante que sobe e desce" },
  { id: "trampolim", name: "Trampolim", key: "4", desc: "Impulsiona o coelho para bem alto" },
  // Tábua fina (v10): comprida e fina, para construir pontes sobre os
  // vãos grandes dos mapas de céu e de noite. Sólida, dá para andar em
  // cima, e fixa com prego como as outras.
  { id: "tabua-fina", name: "Tábua Fina", key: "5", desc: "Ponte comprida e fina para os vãos grandes" },
  // Mola (v17): o xamã coloca NO AR e quem encosta nela VOA bem alto
  // (bem mais que o trampolim). Não é sólida: só o encostar lança.
  { id: "mola", name: "Mola", key: "6", desc: "No ar: encostou, voa bem alto" },
];

const SHAMAN_LIMITS = { maxObjectsPerMap: 10, placeCooldownMs: 1000 };
// (v16) Não há mais tempo de vida: o item do xamã fica até o fim do
// mapa (antes sumia em 30 s, balão 20 s).

// Aparência padrão de um coelho novo.
const DEFAULT_APPEARANCE = {
  fur: "branco",
  hair: "nenhum",
  eyes: "castanho",
  ears: "compridas",
  hat: "nenhum",
  clothes: "nenhuma",
  wings: "nenhuma",
  glasses: "nenhum",
};

// Itens que todo coelho novo já tem (os grátis). Uma cópia nova a cada
// chamada, para ninguém mexer no padrão dos outros por acidente.
// O servidor e o navegador usam isto quando a conta/save é antiga e
// ainda não tem uma categoria (ex.: "glasses", que chegou na v8).
function freshOwned() {
  return { fur: ["branco", "marrom"], hair: ["nenhum"], eyes: ["castanho"], ears: ["compridas"], hat: ["nenhum"], clothes: ["nenhuma"], wings: ["nenhuma"], glasses: ["nenhum"] };
}

const CATALOG = {
  fur: FUR_COLORS,
  hair: HAIR_STYLES,
  eyes: EYE_COLORS,
  ears: EAR_SHAPES,
  hat: HATS,
  clothes: CLOTHES,
  wings: WINGS,
  glasses: GLASSES,
};

function findItem(category, id) {
  const list = CATALOG[category];
  if (!list) return null;
  return list.find((it) => it.id === id) || null;
}

if (typeof module !== "undefined") {
  module.exports = { FUR_COLORS, HAIR_STYLES, EYE_COLORS, EAR_SHAPES, HATS, CLOTHES, GLASSES, WINGS, SHAMAN_ITEMS, SHAMAN_LIMITS, DEFAULT_APPEARANCE, freshOwned, CATALOG, findItem };
}
if (typeof window !== "undefined") {
  window.TOCA_ITEMS = { FUR_COLORS, HAIR_STYLES, EYE_COLORS, EAR_SHAPES, HATS, CLOTHES, GLASSES, WINGS, SHAMAN_ITEMS, SHAMAN_LIMITS, DEFAULT_APPEARANCE, freshOwned, CATALOG, findItem };
}
