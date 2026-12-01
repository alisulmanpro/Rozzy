// AUTO-GENERATED from catalogue/products.json by scripts/sync-catalogue.mjs. Do not edit by hand.
// To change a product: edit catalogue/products.json, then run `pnpm run catalogue:sync`.
import type { ProductUnit } from './products';

export type CatalogueCategory =
  | 'grain'
  | 'spice'
  | 'veg'
  | 'liquid'
  | 'bottle'
  | 'dairy'
  | 'dozen'
  | 'mombatti'
  | 'piece_goods'
  | 'packaged';

export type CatalogueEntry = {
  /** Canonical id. The NLU returns exactly this as `product`. */
  id: string;
  name: string;
  category: CatalogueCategory;
  unit: ProductUnit;
  /** Demo price in rupees per `unit`. The shopkeeper edits it. */
  price: number;
  /** Unit meant when only a count is said ("2 ande"). */
  spokenUnit?: ProductUnit;
  /** Roman Urdu spellings. */
  spellings: string[];
  /** Extra Roman Punjabi spellings. */
  paSpellings?: string[];
};

export const CATALOGUE: readonly CatalogueEntry[] = [
  {"id":"ata","name":"Ata","category":"grain","unit":"kg","price":40,"spellings":["ata","aata","atta"]},
  {"id":"maida","name":"Maida","category":"grain","unit":"kg","price":120,"spellings":["maida","meda","menda"]},
  {"id":"chawal","name":"Chawal","category":"grain","unit":"kg","price":90,"spellings":["chawal","chaval","sella"],"paSpellings":["chaul","chawal"]},
  {"id":"cheeni","name":"Cheeni","category":"grain","unit":"kg","price":150,"spellings":["cheeni","chini","cheni","khand"],"paSpellings":["khand","khaand","chini"]},
  {"id":"namak","name":"Namak","category":"spice","unit":"kg","price":40,"spellings":["namak","namuk","sendha namak"],"paSpellings":["loon","noon"]},
  {"id":"lal_mirch","name":"Lal mirch","category":"spice","unit":"kg","price":900,"spellings":["lal mirch"],"paSpellings":["mirchan","lal mirch"]},
  {"id":"haldi","name":"Haldi","category":"spice","unit":"kg","price":800,"spellings":["haldi","haldee"]},
  {"id":"dhania","name":"Dhania","category":"spice","unit":"kg","price":600,"spellings":["dhania","dhaniya"]},
  {"id":"zeera","name":"Zeera","category":"spice","unit":"kg","price":800,"spellings":["zeera","jeera"]},
  {"id":"daal_chana","name":"Daal chana","category":"grain","unit":"kg","price":220,"spellings":["daal chana","chana daal"]},
  {"id":"daal_masoor","name":"Daal masoor","category":"grain","unit":"kg","price":240,"spellings":["daal masoor","masoor daal","masoor"]},
  {"id":"daal_mash","name":"Daal mash","category":"grain","unit":"kg","price":400,"spellings":["daal mash","mash daal"]},
  {"id":"chanay","name":"Chanay","category":"grain","unit":"kg","price":300,"spellings":["chanay","chane"],"paSpellings":["channe","chanay"]},
  {"id":"lobia","name":"Lobia","category":"grain","unit":"kg","price":350,"spellings":["lobia","lobiya"]},
  {"id":"doodh","name":"Doodh","category":"liquid","unit":"litre","price":200,"spellings":["doodh","dudh","dhudh"],"paSpellings":["dudh","dhud","dhudh"]},
  {"id":"dahi","name":"Dahi","category":"dairy","unit":"kg","price":150,"spellings":["dahi","dahee","yogurt"],"paSpellings":["dahi","dahin"]},
  {"id":"makhan","name":"Makhan","category":"dairy","unit":"kg","price":2000,"spellings":["makhan","makkhan"]},
  {"id":"ghee","name":"Ghee","category":"dairy","unit":"kg","price":560,"spellings":["ghee","desi ghee","ghiu"],"paSpellings":["ghiu","ghee"]},
  {"id":"tel","name":"Tel","category":"liquid","unit":"litre","price":520,"spellings":["tel","oil","cooking oil","banaspati"]},
  {"id":"anday","name":"Anday","category":"dozen","unit":"dozen","price":360,"spokenUnit":"piece","spellings":["anday","ande","auday"],"paSpellings":["ande","auday"]},
  {"id":"chai_patti","name":"Chai patti","category":"dairy","unit":"kg","price":600,"spellings":["chai patti","chai","chaipatti"],"paSpellings":["chah patti","chah"]},
  {"id":"sabun","name":"Sabun","category":"piece_goods","unit":"piece","price":80,"spokenUnit":"piece","spellings":["sabun","soap"]},
  {"id":"surf","name":"Surf","category":"dairy","unit":"kg","price":400,"spellings":["surf","washing powder"]},
  {"id":"biscuit","name":"Biscuit","category":"packaged","unit":"packet","price":60,"spokenUnit":"packet","spellings":["biscuit","biscut","parle g"]},
  {"id":"noodles","name":"Noodles","category":"packaged","unit":"packet","price":70,"spokenUnit":"packet","spellings":["noodles","nudles"]},
  {"id":"aloo","name":"Aloo","category":"veg","unit":"kg","price":60,"spellings":["aloo","alu","potato"],"paSpellings":["aloo","alu","aaloo"]},
  {"id":"pyaz","name":"Pyaaz","category":"veg","unit":"kg","price":80,"spellings":["pyaz","pyaaz"],"paSpellings":["piyaz","pyaz","gandhe"]},
  {"id":"tamatar","name":"Tamatar","category":"veg","unit":"kg","price":90,"spellings":["tamatar","tamater","timatar"],"paSpellings":["tamatar","timatar"]},
  {"id":"lehsan","name":"Lehsan","category":"spice","unit":"kg","price":400,"spellings":["lehsan","lehsun"],"paSpellings":["lasan","lehsan"]},
  {"id":"adrak","name":"Adrak","category":"spice","unit":"kg","price":350,"spellings":["adrak","adrakh","adraka"]},
  {"id":"kela","name":"Kela","category":"dozen","unit":"dozen","price":250,"spokenUnit":"piece","spellings":["kela","kaila"],"paSpellings":["kele","kela"]},
  {"id":"seb","name":"Seb","category":"veg","unit":"kg","price":400,"spellings":["seb","saib"],"paSpellings":["seb"]},
  {"id":"gur","name":"Gur","category":"grain","unit":"kg","price":220,"spellings":["gur","gurr"],"paSpellings":["gudd","gur"]},
  {"id":"khajoor","name":"Khajoor","category":"grain","unit":"kg","price":600,"spellings":["khajoor","khajur"]},
  {"id":"badam","name":"Badam","category":"grain","unit":"kg","price":2400,"spellings":["badam","badaam"]},
  {"id":"bread","name":"Bread","category":"piece_goods","unit":"piece","price":200,"spokenUnit":"piece","spellings":["double roti","bread"]},
  {"id":"cold_drink","name":"Cold drink","category":"bottle","unit":"piece","price":120,"spokenUnit":"piece","spellings":["cold drink","coke"]},
  {"id":"machis","name":"Machis","category":"piece_goods","unit":"packet","price":30,"spokenUnit":"packet","spellings":["machis","maachis"]},
  {"id":"mombatti","name":"Mombatti","category":"mombatti","unit":"packet","price":100,"spokenUnit":"packet","spellings":["mombatti","mombati"]},
  {"id":"ilachi","name":"Ilachi","category":"spice","unit":"gram","price":9,"spellings":["ilachi","elaichi","ilaychi"]},
  {"id":"laung","name":"Laung","category":"spice","unit":"kg","price":900,"spellings":["laung","loung"]},
  {"id":"suji","name":"Suji","category":"grain","unit":"kg","price":130,"spellings":["suji","sooji"]},
  {"id":"besan","name":"Besan","category":"grain","unit":"kg","price":160,"spellings":["besan","basan"]},
  {"id":"daal_moong","name":"Daal moong","category":"grain","unit":"kg","price":280,"spellings":["daal moong","moong"]},
  {"id":"makki_ka_ata","name":"Makki ka ata","category":"grain","unit":"kg","price":90,"spellings":["makki ka ata","makki"]},
  {"id":"basmati_chawal","name":"Basmati chawal","category":"grain","unit":"kg","price":320,"spellings":["basmati chawal","basmati"]},
  {"id":"shimla_mirch","name":"Shimla mirch","category":"veg","unit":"kg","price":120,"spellings":["shimla mirch","shimla"]},
  {"id":"hari_mirch","name":"Hari mirch","category":"veg","unit":"kg","price":160,"spellings":["hari mirch"]},
  {"id":"bhindi","name":"Bhindi","category":"veg","unit":"kg","price":100,"spellings":["bhindi"]},
  {"id":"baingan","name":"Baingan","category":"veg","unit":"kg","price":90,"spellings":["baingan","bengan"]},
  {"id":"kheera","name":"Kheera","category":"veg","unit":"kg","price":60,"spellings":["kheera","kakdi"]},
  {"id":"shampoo","name":"Shampoo","category":"piece_goods","unit":"piece","price":450,"spokenUnit":"piece","spellings":["shampoo"]},
  {"id":"toothpaste","name":"Toothpaste","category":"piece_goods","unit":"piece","price":250,"spokenUnit":"piece","spellings":["toothpaste","colgate"]},
  {"id":"toothbrush","name":"Toothbrush","category":"piece_goods","unit":"piece","price":120,"spokenUnit":"piece","spellings":["toothbrush","brush"]},
  {"id":"rusk","name":"Rusk","category":"packaged","unit":"packet","price":80,"spokenUnit":"packet","spellings":["rusk","toast"]},
];
