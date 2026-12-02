// Adapted from Atomic CRM search/searchModel.ts, commit 3db4d5befc143a8def15ce4c1f504b0918a287fc.
// Copyright (c) 2024-present, Francois Zaninotto, Marmelab. MIT license; see THIRD_PARTY.md.
// JavaScript adaptation of the upstream unaccented word-prefix matching helpers.
const WORD = /[\p{L}\p{N}]+/gu;
const FOLDED_LETTERS = {æ:"ae",ð:"d",ø:"o",þ:"th",ß:"ss",đ:"d",ħ:"h",ı:"i",ĳ:"ij",ĸ:"q",ŀ:"l",ł:"l",ŋ:"n",œ:"oe",ŧ:"t",ſ:"s"};
const FOLDABLE_LETTER = new RegExp("["+Object.keys(FOLDED_LETTERS).join("")+"]","g");
export const normalize = value => String(value??"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(FOLDABLE_LETTER,letter=>FOLDED_LETTERS[letter]);
export const getSearchTerms = query => [...new Set(normalize(query).match(WORD)??[])];
export const matchesAllTerms = (text,terms) => {const words=normalize(text).match(WORD)??[];return terms.every(term=>words.some(word=>word.startsWith(term)));};
