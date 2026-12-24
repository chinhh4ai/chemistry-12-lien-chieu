/** 118 nguyên tố: ký hiệu, tên IUPAC, nguyên tử khối (số trong ngoặc: đồng vị bền nhất). */
const RAW = `H Hydrogen 1,008|He Helium 4,003|Li Lithium 6,94|Be Beryllium 9,012|B Boron 10,81|C Carbon 12,011|N Nitrogen 14,007|O Oxygen 15,999|F Fluorine 18,998|Ne Neon 20,180|Na Sodium 22,990|Mg Magnesium 24,305|Al Aluminium 26,982|Si Silicon 28,085|P Phosphorus 30,974|S Sulfur 32,06|Cl Chlorine 35,45|Ar Argon 39,95|K Potassium 39,098|Ca Calcium 40,078|Sc Scandium 44,956|Ti Titanium 47,867|V Vanadium 50,942|Cr Chromium 51,996|Mn Manganese 54,938|Fe Iron 55,845|Co Cobalt 58,933|Ni Nickel 58,693|Cu Copper 63,546|Zn Zinc 65,38|Ga Gallium 69,723|Ge Germanium 72,630|As Arsenic 74,922|Se Selenium 78,971|Br Bromine 79,904|Kr Krypton 83,798|Rb Rubidium 85,468|Sr Strontium 87,62|Y Yttrium 88,906|Zr Zirconium 91,224|Nb Niobium 92,906|Mo Molybdenum 95,95|Tc Technetium (97)|Ru Ruthenium 101,07|Rh Rhodium 102,91|Pd Palladium 106,42|Ag Silver 107,87|Cd Cadmium 112,41|In Indium 114,82|Sn Tin 118,71|Sb Antimony 121,76|Te Tellurium 127,60|I Iodine 126,90|Xe Xenon 131,29|Cs Caesium 132,91|Ba Barium 137,33|La Lanthanum 138,91|Ce Cerium 140,12|Pr Praseodymium 140,91|Nd Neodymium 144,24|Pm Promethium (145)|Sm Samarium 150,36|Eu Europium 151,96|Gd Gadolinium 157,25|Tb Terbium 158,93|Dy Dysprosium 162,50|Ho Holmium 164,93|Er Erbium 167,26|Tm Thulium 168,93|Yb Ytterbium 173,05|Lu Lutetium 174,97|Hf Hafnium 178,49|Ta Tantalum 180,95|W Tungsten 183,84|Re Rhenium 186,21|Os Osmium 190,23|Ir Iridium 192,22|Pt Platinum 195,08|Au Gold 196,97|Hg Mercury 200,59|Tl Thallium 204,38|Pb Lead 207,2|Bi Bismuth 208,98|Po Polonium (209)|At Astatine (210)|Rn Radon (222)|Fr Francium (223)|Ra Radium (226)|Ac Actinium (227)|Th Thorium 232,04|Pa Protactinium 231,04|U Uranium 238,03|Np Neptunium (237)|Pu Plutonium (244)|Am Americium (243)|Cm Curium (247)|Bk Berkelium (247)|Cf Californium (251)|Es Einsteinium (252)|Fm Fermium (257)|Md Mendelevium (258)|No Nobelium (259)|Lr Lawrencium (262)|Rf Rutherfordium (267)|Db Dubnium (268)|Sg Seaborgium (269)|Bh Bohrium (270)|Hs Hassium (269)|Mt Meitnerium (278)|Ds Darmstadtium (281)|Rg Roentgenium (282)|Cn Copernicium (285)|Nh Nihonium (286)|Fl Flerovium (289)|Mc Moscovium (290)|Lv Livermorium (293)|Ts Tennessine (294)|Og Oganesson (294)`;

export type Kind = "alkali" | "earth" | "transition" | "post" | "metalloid" | "nonmetal" | "halogen" | "noble" | "lanthanide" | "actinide" | "unknown";
export type El = { z: number; sym: string; name: string; mass: string; period: number; group: number | null; row: number; col: number; kind: Kind };

const NOBLE = [2, 10, 18, 36, 54, 86, 118];
function place(z: number) {
  const period = NOBLE.findIndex((n) => z <= n) + 1, start = period === 1 ? 1 : NOBLE[period - 2] + 1, i = z - start;
  if (period === 1) return { period, row: 1, col: z === 1 ? 1 : 18 };
  if (period <= 3) return { period, row: period, col: i < 2 ? i + 1 : i + 11 };
  if (period <= 5) return { period, row: period, col: i + 1 };
  if (i >= 2 && i <= 16) return { period, row: period + 2, col: i + 1 }; // La–Lu, Ac–Lr nằm hai hàng dưới
  return { period, row: period, col: i < 2 ? i + 1 : i - 13 };
}
const has = (s: string, sym: string) => s.split(" ").includes(sym);
function kindOf(z: number, sym: string, col: number, row: number): Kind {
  if (row === 8) return "lanthanide";
  if (row === 9) return "actinide";
  if (z >= 109 && z !== 112) return "unknown";
  if (NOBLE.includes(z)) return "noble";
  if (has("H C N O P S Se", sym)) return "nonmetal";
  if (has("F Cl Br I At", sym)) return "halogen";
  if (has("B Si Ge As Sb Te", sym)) return "metalloid";
  return col === 1 ? "alkali" : col === 2 ? "earth" : col <= 12 ? "transition" : "post";
}
export const ELEMENTS: El[] = RAW.split("|").map((s, k) => {
  const [sym, name, mass] = s.split(" "), z = k + 1, p = place(z);
  return { z, sym, name, mass, ...p, group: p.row > 7 ? null : p.col, kind: kindOf(z, sym, p.col, p.row) };
});

const ROMAN = ["", "IA", "IIA", "IIIB", "IVB", "VB", "VIB", "VIIB", "VIIIB", "VIIIB", "VIIIB", "IB", "IIB", "IIIA", "IVA", "VA", "VIA", "VIIA", "VIIIA"];
export const groupName = (g: number | null) => (g ? ROMAN[g] : "");

export const KIND: Record<Kind, { label: string; bg: string }> = {
  alkali: { label: "Kim loại kiềm", bg: "#ffc9bf" }, earth: { label: "Kim loại kiềm thổ", bg: "#ffdca3" },
  transition: { label: "Kim loại chuyển tiếp", bg: "#c5dcfb" }, post: { label: "Kim loại khác", bg: "#bfe8e4" },
  metalloid: { label: "Á kim", bg: "#e2e7a6" }, nonmetal: { label: "Phi kim", bg: "#c0ebc4" },
  halogen: { label: "Halogen", bg: "#f6cbe5" }, noble: { label: "Khí hiếm", bg: "#dacdf9" },
  lanthanide: { label: "Họ lanthanide", bg: "#d3e3e9" }, actinide: { label: "Họ actinide", bg: "#e8d9cd" }, unknown: { label: "Chưa rõ tính chất", bg: "#e6e9ed" },
};
/** Nguyên tố chính trong tám chương Hóa học 12. */
export const CHAPTERS: { title: string; syms: string }[] = [
  { title: "Ester – Lipid", syms: "C H O Na K" }, { title: "Carbohydrate", syms: "C H O Cu Ag Br" }, { title: "Hợp chất chứa nitrogen", syms: "C H O N" },
  { title: "Polymer", syms: "C H O N Cl S" }, { title: "Pin điện và điện phân", syms: "Zn Cu Ag Pb Li H Na Cl Al" }, { title: "Đại cương kim loại", syms: "Li Na Mg Al K Ca Cr Fe Ni Cu Zn Ag Sn W Os Pt Au Hg Pb" },
  { title: "Nhóm IA và IIA", syms: "Li Na K Rb Cs Fr Be Mg Ca Sr Ba Ra" }, { title: "Kim loại chuyển tiếp, phức chất", syms: "Sc Ti V Cr Mn Fe Co Ni Cu" },
];
