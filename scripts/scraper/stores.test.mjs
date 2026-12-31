// Records from real items of the shops added on 2026-12-31, trimmed to the fields used.
import { describe, expect, test } from "bun:test";
import { parseArtlineListing } from "./adapters/artline.mjs";
import { parseBozeListing } from "./adapters/boze.mjs";
import { parseEsunListing } from "./adapters/esunua.mjs";
import { parseWooItem, wooPrice } from "./adapters/woocommerce.mjs";
import { STORES } from "./stores.mjs";

const store = (id, type = "manufacturer") => ({ ...STORES.find((s) => s.id === id), type });
const attr = (name, ...terms) => ({ name, terms: terms.map((t) => ({ name: t })) });
const uah = (price, minor) => ({ price, currency_minor_unit: minor, currency_code: "UAH" });

describe("WooCommerce", () => {
  test("prices are integers in minor units, whatever the shop's setting", () => {
    expect([wooPrice(uah("1098", 0)), wooPrice(uah("13600", 1)), wooPrice(uah("49000", 2)), wooPrice(uah("0", 2))]).toEqual([1098, 1360, 490, null]);
  });

  test("Тірапласт: weight and colour from the name", () => {
    const p = parseWooItem({ name: "Пластик філамент 1.75 мм ABS 0,65 кг сірий до 3Д-принтера", permalink: "u", prices: uah("348", 0), is_in_stock: true, attributes: [] }, store("tiraplast"));
    expect(p).toMatchObject({ brand: "Тірапласт", material: "ABS", color: "сірий", weightKg: 0.65, diameterMm: 1.75, pricePerSpool: 348, inStock: true });
    expect("origin" in p).toBe(false);
  });

  const skywire = { name: "Філамент PLA+ «Гелловін» 023", permalink: "u", prices: uah("49000", 2), is_in_stock: true, attributes: [attr("Вага", "1 кг")], categories: [{ name: "Філамент 1 кг" }, { name: "Помаранчеві філаменти" }] };
  test("SkyWire: spool and refill are separate records with their own prices", () => {
    const refill = parseWooItem(skywire, store("skywire"), { variation: "ФОРМАТ ПОСТАЧАННЯ: Без котушки універсал, Вага: 1 кг", permalink: "u?r", prices: uah("49000", 2), is_in_stock: true });
    const spool = parseWooItem(skywire, store("skywire"), { variation: "ФОРМАТ ПОСТАЧАННЯ: З котушкою, Вага: 1 кг", permalink: "u?s", prices: uah("53000", 2), is_in_stock: false });
    expect(refill).toMatchObject({ name: "Філамент PLA+ «Гелловін» 023, без котушки", pricePerKg: 490, color: "помаранчевий", material: "PLA+" });
    expect(spool).toMatchObject({ name: "Філамент PLA+ «Гелловін» 023", pricePerKg: 530, inStock: false });
  });
  test("a shop's own colour name is kept when nothing else tells the colour", () => {
    expect(parseWooItem({ ...skywire, name: "Філамент PETG «Капучино» 022", categories: [] }, store("skywire")).color).toBe("капучино");
  });

  const ua3d = (name, ...attributes) => parseWooItem({ name, permalink: "u", prices: uah("13600", 1), is_in_stock: true, attributes }, store("ua3d", "shop"));
  test("UA3D: only listed foreign brands, marked as imported", () => {
    expect(ua3d("Філамент Bambu Lab PLA Basic Yellow, 1.75кг, 1кг, жовтий")).toMatchObject({ brand: "Bambu Lab", origin: "imported", brandCountry: "CN", weightKg: 1, color: "жовтий", pricePerKg: 1360 });
    expect(ua3d("Філамент DSF PETG Khaki, 1.75мм, 1кг, хакі")).toBeNull();
    expect(ua3d("Філамент MF Elastan D100 Black, 1.75мм, 0.75кг, чорний")).toBeNull();
    expect(ua3d("Філамент PERFEKT PETG Basic Black, 1.75 мм, 1 кг, чорний", attr("Країна", "Україна"))).toBeNull();
  });
  test("support material, samples and accessories are not filament spools", () => {
    expect(ua3d("Філамент Bambu Lab Support for PLA/ PETG Nature, 1.75 мм, 0.5кг, бежевий")).toBeNull();
    expect(parseWooItem({ name: "Пластик тестовий філамент 1.75 мм PLA 0,75 кг мікс", permalink: "u", prices: uah("3400", 0) }, store("tiraplast"))).toBeNull();
    expect(parseWooItem({ name: "Розбірна котушка SUNLU на 3 кг рефіли", permalink: "u", prices: uah("16000", 2) }, store("skywire"))).toBeNull();
  });
});

test("BOZE listing card", () => {
  const card = (title, sticker) => `<div class="product-layout x"> <a href="https://boze.com.ua/PLA-ua/pla-x-ua"> <img src="https://boze.com.ua/image/cache/catalog/x-228x228.jpg" /></a>
    <div class="sc-module-sticker br-4">${sticker}</div> <a href="https://boze.com.ua/PLA-ua/pla-x-ua" class="sc-module-title dark-text">${title}</a>
    <div><span>Код товару: </span>PLALG0204</div> <span class="sc-module-price fw-800">1 250 грн.</span>`;
  const [a, b] = parseBozeListing(card("PLA СВІТЛО СІРИЙ 1KG", "В наявності") + card("PLA ЗЕЛЕНЕ ЯБЛУКО 1KG", "Продано"), store("boze"), "PLA");
  expect(a).toMatchObject({ url: "https://boze.com.ua/pla-x-ua", image: "https://boze.com.ua/image/cache/catalog/x-228x228.jpg", color: "світло-сірий", weightKg: 1, pricePerSpool: 1250, sku: "PLALG0204", inStock: true });
  expect(b).toMatchObject({ color: "зелене яблуко", inStock: false });
});

test("Artline listing: spools only, stock from the buy button", () => {
  const card = (name, brand, price, extra = "") => `<div data-ga-product data-id="1" data-name="${name}" data-price="${price}" data-category="" data-brand="${brand}">
    <a href="https://artline.ua/uk/product/x"><img\n  class="goods-card__image"\n  src="https://img/x.webp"></a><a data-pre-order="0">${extra}</a></div>`;
  const out = parseArtlineListing(
    card("PETG Basic Filament (пластик) для 3D принтера Bambu Lab 1кг, 1.75мм, синій, без котушки (G00-B00)", "Bambu Lab", 899) +
      card("Rapid PLA Plus Filament (пластик) для 3D принтера ELEGOO 3кг, 1.75мм, зелений (50.203.0355)", "ELEGOO", 1999, "Повідомити") +
      card("Фотополімерна смола ELEGOO ABS-like 1кг, синя (50.103.0107)", "ELEGOO", 1299) +
      card("PETG Filament (пластик) для 3D принтера CREALITY 11кг+1кг, 1.75мм, чорний (1)", "Creality", 6000),
    store("artline", "shop"),
  );
  expect(out).toHaveLength(2);
  expect(out[0]).toMatchObject({ material: "PETG", color: "синій", sku: "G00-B00", image: "https://img/x.webp", pricePerKg: 899, inStock: true, origin: "imported" });
  expect(out[1]).toMatchObject({ material: "PLA+", weightKg: 3, inStock: false });
});

test("eSUN Ukraine listing: English colours, price with a space, stock", () => {
  const card = (name, price, pill) => `<article class="card"><img src="https://img/360/1.jpg?a" srcset="x"><h3 class="card__title"><a href="/products/x">Філамент для 3D-принтера eSUN ${name}, 1 кг</a></h3><strong class="card__price">${price} грн</strong><span class="pill">${pill}</span></article>`;
  const [a, b, c] = parseEsunListing(card("ASA+ Cold White", "1 222", "В наявності") + card("PETG-CF Dark Grey", "1\u00a0316", "Немає в наявності") + card("TPU-87A CLEAR", "2 115", "В наявності"), store("esunua", "shop"));
  expect(a).toMatchObject({ brand: "eSUN", origin: "imported", material: "ASA+", color: "білий", pricePerKg: 1222, diameterMm: 1.75, weightKg: 1, inStock: true, url: "https://esunua.com/products/x", image: "https://img/360/1.jpg?a" });
  expect(b).toMatchObject({ material: "PETG-CF", color: "темно-сірий", pricePerSpool: 1316, inStock: false });
  expect(c).toMatchObject({ material: "TPU", color: "прозорий" });
});
