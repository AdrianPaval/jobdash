const simple = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z]+/g, " ")
    .trim();

/** Every Italian province, by the start of its name: "Reggio" is Reggio Calabria and Reggio Emilia. */
const PROVINCES = (
  "Agrigento, Alessandria, Ancona, Aosta, Arezzo, Ascoli, Asti, Avellino, Bari, Barletta, Belluno, " +
  "Benevento, Bergamo, Biella, Bologna, Bolzano, Brescia, Brindisi, Cagliari, Caltanissetta, " +
  "Campobasso, Caserta, Catania, Catanzaro, Chieti, Como, Cosenza, Cremona, Crotone, Cuneo, Enna, " +
  "Fermo, Ferrara, Firenze, Foggia, Forlì, Frosinone, Genova, Gorizia, Grosseto, Imperia, Isernia, " +
  "L'Aquila, La Spezia, Latina, Lecce, Lecco, Livorno, Lodi, Lucca, Macerata, Mantova, Massa, Matera, " +
  "Messina, Milano, Modena, Monza, Napoli, Novara, Nuoro, Oristano, Padova, Palermo, Parma, Pavia, " +
  "Perugia, Pesaro, Pescara, Piacenza, Pisa, Pistoia, Pordenone, Potenza, Prato, Ragusa, Ravenna, " +
  "Reggio, Rieti, Rimini, Roma, Rovigo, Salerno, Sassari, Savona, Siena, Siracusa, Sondrio, Sud " +
  "Sardegna, Taranto, Teramo, Terni, Torino, Trapani, Trento, Treviso, Trieste, Udine, Varese, " +
  "Venezia, Verbano, Vercelli, Verona, Vibo, Vicenza, Viterbo"
)
  .split(", ")
  .map(simple);

/** Whether this is an Italian province. A place we don't know could be abroad. */
export const isInItaly = (place: string) =>
  PROVINCES.some((province) => `${simple(place)} `.startsWith(`${province} `));
