import { describe, expect, it } from "vitest";
import { dictProblems, flatten, placeholders, textProblems } from "../src/rules";

const ok = { ru: { a: "Заказ №{{n}}", b: "Shaeen Adolt", c: "кг" }, fa: { a: "سفارش {{n}}", b: "Shaeen Adolt", c: "کیلو" }, uz: { a: "Buyurtma {{n}}", b: "Shaeen Adolt", c: "kg" }, tg: { a: "Фармоиши {{n}}", b: "Shaeen Adolt", c: "кг" }, tr: { a: "Sipariş {{n}}", b: "Shaeen Adolt", c: "kg" }, en: { a: "Order {{n}}", b: "Shaeen Adolt", c: "kg" } };

describe("translation rules", () => {
  it("accept complete translations, brand names and shared units", () => {
    expect(dictProblems(ok)).toEqual([]);
  });

  it("catch missing and extra keys, empty texts and placeholders that differ", () => {
    const bad = { ...ok, tg: { a: "Фармоиши {{number}}", c: " " }, tr: { ...ok.tr, d: "fazla" } };
    expect(dictProblems(bad)).toEqual([
      "tg: missing b",
      "tg: a has placeholders {number}, Russian has {n}",
      'tg: c empty: " "',
      "tr: extra key d",
    ]);
  });

  it("let currency signs through but not letters or digits of another script", () => {
    expect(textProblems("ru", "500 ؋")).toEqual([]);
    expect(textProblems("ru", "۵۰۰ ؋")).toEqual(["contains Arabic script"]);
    expect(textProblems("en", "100 сомони")).toEqual(["contains Cyrillic"]);
  });

  it("catch texts left in Russian or English", () => {
    const bad = { ...ok, tg: { ...ok.tg, a: "Заказ №{{n}}" }, tr: { ...ok.tr, a: "Order {{n}}" } };
    expect(dictProblems(bad)).toEqual(['tg: a is the Russian text, untranslated: "Заказ №{{n}}"', 'tr: a is the English text, untranslated: "Order {{n}}"']);
  });

  it("catch foreign scripts and letters of a neighbouring language", () => {
    expect(textProblems("uz", "Заказ")).toEqual(["contains Cyrillic"]);
    expect(textProblems("fa", "Заказ")).toEqual(["contains Cyrillic"]);
    expect(textProblems("en", "سفارش")).toEqual(["contains Arabic script"]);
    expect(textProblems("tg", "Мы приедем")).toEqual(["contains Russian letters щ/ы (not Tajik)"]);
    expect(textProblems("uz", "Sipariş")).toEqual(["contains Turkish letters (not Uzbek)"]);
    expect(textProblems("tr", "Buyurtma bo‘ldi")).toEqual(["contains Uzbek o‘/g‘ (not Turkish)"]);
    expect(textProblems("fa", "كتاب")).toEqual(["contains Arabic ي/ك (Persian writes ی/ک)"]);
    expect(textProblems("fa", "کتاب Shaeen Adolt")).toEqual([]);
  });

  it("flatten nested dictionaries and lists", () => {
    expect([...flatten({ a: { b: "x" }, days: ["Пн", "Вт"] })]).toEqual([["a.b", "x"], ["days.0", "Пн"], ["days.1", "Вт"]]);
    expect(placeholders("{{b}} и {{ a }}")).toEqual(["a", "b"]);
  });
});
