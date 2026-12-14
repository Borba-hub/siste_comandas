/* =====================================================================
 * MARCOS LANCHES — CARDÁPIO
 * Preços em centavos (800 = R$ 8,00) para evitar erros de arredondamento.
 * ===================================================================== */

/* Observações rápidas (chips) por tipo de item. */
const NOTE_SETS = {
  lanche:  ['Sem salada', 'Sem cebola', 'Sem tomate', 'Sem molho da casa', 'Sem ovo', 'Sem bacon',
            'Bem passado', 'Ao ponto', 'Mal passado', 'Cortar ao meio', 'Pra viagem'],
  pastel:  ['Bem frito', 'Sem cebola', 'Sem orégano', 'Cortar ao meio', 'Pra viagem'],
  petisco: ['Sem salada', 'Molho à parte', 'Bem passado', 'Pra viagem'],
  batata:  ['Bem crocante', 'Pouco sal', 'Pra viagem'],
  suco:    ['Sem açúcar', 'Pouco açúcar', 'Sem gelo', 'Pra viagem'],
  bebida:  ['Bem gelada', 'Com copo', 'Copo com gelo', 'Com limão'],
};

const ADDON_LEITE   = { id: 'leite',   name: 'Ao leite',        price: 200 };
const ADDON_CHEDBAC = { id: 'chedbac', name: 'Cheddar e Bacon', price: 500 };

const CATEGORIES = [
  { id: 'sucos',     name: 'Sucos',        icon: '🧃', station: 'bar' },
  { id: 'lata',      name: 'Refri Lata',   icon: '🥫', station: 'bar' },
  { id: 'litro1',    name: 'Refri 1L',     icon: '🥤', station: 'bar' },
  { id: 'litro2',    name: 'Refri 2L',     icon: '🍾', station: 'bar' },
  { id: 'cervejas',  name: 'Cervejas',     icon: '🍺', station: 'bar' },
  { id: 'longneck',  name: 'Longneck',     icon: '🍻', station: 'bar' },
  { id: 'cachaca',   name: 'Cachaça',      icon: '🥃', station: 'bar' },
  { id: 'torres',    name: 'Torres',       icon: '🗼', station: 'bar' },
  { id: 'baldes',    name: 'Baldes',       icon: '🪣', station: 'bar' },
  { id: 'hamb',      name: 'Hambúrgueres', icon: '🍔', station: 'cozinha' },
  { id: 'pasteis',   name: 'Pastéis',      icon: '🥟', station: 'cozinha' },
  { id: 'batatas',   name: 'Batatas',      icon: '🍟', station: 'cozinha' },
  { id: 'petiscos',  name: 'Petiscos',     icon: '🍤', station: 'cozinha' },
  { id: 'especiais', name: 'Artesanais',   icon: '⭐', station: 'cozinha' },
];

/* Campos: id, cat, name, desc, price, notes (chave de NOTE_SETS),
 * addons (acréscimos opcionais), quick (id do acréscimo com botão rápido na lista),
 * groups (escolhas obrigatórias: [{ name, required, choices:[{name, price}] }]) */
const PRODUCTS = [
  // SUCOS
  { id: 'suco-graviola', cat: 'sucos', name: 'Suco de Graviola', price: 800, notes: 'suco', addons: [ADDON_LEITE], quick: 'leite' },
  { id: 'suco-maracuja', cat: 'sucos', name: 'Suco de Maracujá', price: 800, notes: 'suco', addons: [ADDON_LEITE], quick: 'leite' },
  { id: 'suco-caja',     cat: 'sucos', name: 'Suco de Cajá',     price: 800, notes: 'suco', addons: [ADDON_LEITE], quick: 'leite' },
  { id: 'suco-uva',      cat: 'sucos', name: 'Suco de Uva',      price: 800, notes: 'suco', addons: [ADDON_LEITE], quick: 'leite' },

  // REFRIGERANTES — LATA
  { id: 'lata-coca',     cat: 'lata', name: 'Coca Cola Lata',     price: 500, notes: 'bebida' },
  { id: 'lata-guarana',  cat: 'lata', name: 'Guaraná Lata',       price: 500, notes: 'bebida' },
  { id: 'lata-pepsi',    cat: 'lata', name: 'Pepsi Lata',         price: 500, notes: 'bebida' },
  { id: 'lata-fanta-l',  cat: 'lata', name: 'Fanta Laranja Lata', price: 500, notes: 'bebida' },
  { id: 'lata-fanta-u',  cat: 'lata', name: 'Fanta Uva Lata',     price: 500, notes: 'bebida' },
  { id: 'lata-cocazero', cat: 'lata', name: 'Coca Zero Lata',     price: 500, notes: 'bebida' },
  { id: 'lata-sprite',   cat: 'lata', name: 'Sprite Lata',        price: 500, notes: 'bebida' },

  // REFRIGERANTES — 1 LITRO
  { id: '1l-guarana', cat: 'litro1', name: 'Guaraná 1 Litro',   price: 800,  notes: 'bebida' },
  { id: '1l-pepsi',   cat: 'litro1', name: 'Pepsi 1 Litro',     price: 800,  notes: 'bebida' },
  { id: '1l-coca',    cat: 'litro1', name: 'Coca Cola 1 Litro', price: 1000, notes: 'bebida' },

  // REFRIGERANTES — 2 LITROS
  { id: '2l-guarana', cat: 'litro2', name: 'Guaraná 2 Litros',   price: 1200, notes: 'bebida' },
  { id: '2l-pepsi',   cat: 'litro2', name: 'Pepsi 2 Litros',     price: 1200, notes: 'bebida' },
  { id: '2l-fanta',   cat: 'litro2', name: 'Fanta 2 Litros',     price: 1200, notes: 'bebida' },
  { id: '2l-coca',    cat: 'litro2', name: 'Coca Cola 2 Litros', price: 1500, notes: 'bebida' },

  // BEBIDAS (CERVEJAS / DOSES)
  { id: 'cerv-itaipava', cat: 'cervejas', name: 'Itaipava', price: 400, notes: 'bebida' },
  { id: 'cerv-devassa',  cat: 'cervejas', name: 'Devassa',  price: 500, notes: 'bebida' },
  { id: 'cerv-amstel',   cat: 'cervejas', name: 'Amstel',   price: 500, notes: 'bebida' },

  // LONGNECK
  { id: 'ln-budweiser', cat: 'longneck', name: 'Budweiser Longneck', price: 800, notes: 'bebida' },
  { id: 'ln-heineken',  cat: 'longneck', name: 'Heineken Longneck',  price: 900, notes: 'bebida' },
  { id: 'ln-stella',    cat: 'longneck', name: 'Stella Longneck',    price: 900, notes: 'bebida' },
  { id: 'ln-corona',    cat: 'longneck', name: 'Corona Longneck',    price: 900, notes: 'bebida' },

  // CACHAÇA
  { id: 'cach-pitu',   cat: 'cachaca', name: 'Pitú',   price: 800 },
  { id: 'cach-matuta', cat: 'cachaca', name: 'Matuta', price: 1600 },

  // TORRES
  { id: 'torre-budweiser', cat: 'torres', name: 'Torre Budweiser 2 Litros', price: 3499, notes: 'bebida' },
  { id: 'torre-devassa',   cat: 'torres', name: 'Torre Devassa 2 Litros',   price: 2999, notes: 'bebida' },

  // BALDES
  { id: 'balde-devassa',   cat: 'baldes', name: 'Balde Devassa',   price: 3000 },
  { id: 'balde-budweiser', cat: 'baldes', name: 'Balde Budweiser', price: 4500 },
  { id: 'balde-stella',    cat: 'baldes', name: 'Balde Stella',    price: 5000 },
  { id: 'balde-heineken',  cat: 'baldes', name: 'Balde Heineken',  price: 5000 },

  // HAMBÚRGUERES
  { id: 'h-xburger',  cat: 'hamb', name: 'X-Burger',  price: 800,  notes: 'lanche', desc: 'Pão de batata, hambúrguer industrial e queijo mussarela' },
  { id: 'h-bauru',    cat: 'hamb', name: 'Bauru',     price: 1000, notes: 'lanche', desc: 'Pão de batata, hambúrguer industrial, ovos, queijo, presunto e salada' },
  { id: 'h-xbacon',   cat: 'hamb', name: 'X-Bacon',   price: 1000, notes: 'lanche', desc: 'Pão de batata, bacon, hambúrguer industrial, queijo e salada' },
  { id: 'h-xbagunca', cat: 'hamb', name: 'X-Bagunça', price: 1300, notes: 'lanche', desc: 'Pão de batata, hambúrguer industrial, queijo, salsicha, bacon, ovos e salada' },
  { id: 'h-xtudo',    cat: 'hamb', name: 'X-Tudo',    price: 1500, notes: 'lanche', desc: 'Pão de batata, hambúrguer industrial, queijo, frango, salsicha, bacon, ovos e salada' },

  // PASTÉIS
  { id: 'p-carnesol',   cat: 'pasteis', name: 'Pastel Carne de Sol',   price: 1200, notes: 'pastel', desc: 'Carne de sol e queijo mussarela' },
  { id: 'p-nordestino', cat: 'pasteis', name: 'Pastel Nordestino',     price: 1400, notes: 'pastel', desc: 'Carne de sol, queijo mussarela, queijo coalho e cebola' },
  { id: 'p-queijo',     cat: 'pasteis', name: 'Pastel Queijo',         price: 1000, notes: 'pastel', desc: 'Queijo mussarela' },
  { id: 'p-pizza',      cat: 'pasteis', name: 'Pastel Pizza',          price: 1000, notes: 'pastel', desc: 'Queijo mussarela, presunto e orégano' },
  { id: 'p-frango',     cat: 'pasteis', name: 'Pastel Frango',         price: 1000, notes: 'pastel', desc: 'Frango com queijo mussarela' },
  { id: 'p-frangoched', cat: 'pasteis', name: 'Pastel Frango Cheddar', price: 1200, notes: 'pastel', desc: 'Frango com catupiry ou cheddar',
    groups: [{ name: 'Recheio', required: true, choices: [{ name: 'Catupiry', price: 0 }, { name: 'Cheddar', price: 0 }] }] },

  // BATATAS
  { id: 'bat-media',  cat: 'batatas', name: 'Batata Média',  price: 1000, notes: 'batata', addons: [ADDON_CHEDBAC], quick: 'chedbac' },
  { id: 'bat-grande', cat: 'batatas', name: 'Batata Grande', price: 1500, notes: 'batata', addons: [ADDON_CHEDBAC], quick: 'chedbac' },

  // PETISCOS
  { id: 'pet-camarao',  cat: 'petiscos', name: 'Camarão Alho e Óleo', price: 4500, notes: 'petisco', desc: 'Camarão, batata frita e salada' },
  { id: 'pet-carnesol', cat: 'petiscos', name: 'Carne de Sol',        price: 4000, notes: 'petisco', desc: 'Carne de sol, batata frita e salada' },
  { id: 'pet-file',     cat: 'petiscos', name: 'Filé de Frango',      price: 3500, notes: 'petisco', desc: 'Frango, batata frita e salada' },
  { id: 'pet-calabresa',cat: 'petiscos', name: 'Calabresa',           price: 3000, notes: 'petisco', desc: 'Calabresa acebolada, batata frita e salada' },

  // ESPECIAIS ARTESANAIS
  { id: 'e-xburg2',     cat: 'especiais', name: 'X-Burg 2',       price: 1400, notes: 'lanche', desc: 'Pão de brioche, 120g de carne artesanal, queijo mussarela, salada e molho da casa' },
  { id: 'e-xbacon2',    cat: 'especiais', name: 'X-Bacon 2',      price: 1900, notes: 'lanche', desc: 'Pão de brioche, 120g de carne artesanal, bacon em tiras, queijo, salada e molho da casa' },
  { id: 'e-xfrango',    cat: 'especiais', name: 'X-Frango',       price: 1900, notes: 'lanche', desc: 'Pão de brioche, 120g carne artesanal, frango, queijo, salada e molho da casa' },
  { id: 'e-xcheddar',   cat: 'especiais', name: 'X-Cheddar',      price: 2000, notes: 'lanche', desc: 'Pão de brioche, 120g carne artesanal, bacon, cheddar, salada e molho da casa' },
  { id: 'e-xcalabresa', cat: 'especiais', name: 'X-Calabresa',    price: 2000, notes: 'lanche', desc: 'Pão de brioche, 120g de carne artesanal, queijo mussarela, calabresa, salada e molho da casa' },
  { id: 'e-nordestino', cat: 'especiais', name: 'Nordestino',     price: 2200, notes: 'lanche', desc: 'Pão de brioche, 120g de carne artesanal, carne de sol desfiada, queijo coalho, cebola roxa, salada e molho da casa' },
  { id: 'e-frangoched', cat: 'especiais', name: 'Frango-Cheddar', price: 2000, notes: 'lanche', desc: 'Pão de brioche, 120g de carne artesanal, frango, mussarela, cheddar, salada e molho da casa' },
  { id: 'e-marcos',     cat: 'especiais', name: 'Marcos Lanches', price: 2400, notes: 'lanche', desc: 'Pão de brioche, 120g carne artesanal, salsicha, ovo, queijo, bacon, salada e molho da casa' },
  { id: 'e-duplox',     cat: 'especiais', name: 'Duplo-X',        price: 2999, notes: 'lanche', desc: 'Duas carnes artesanais de 120g cada, ovo, frango, cheddar, salada e molho da casa' },
];
