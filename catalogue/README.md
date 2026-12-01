# Product catalogue

`products.json` is the **only** product list in this repo. Two things are built from it:

| Reader | How |
|---|---|
| NLU (`nlu/`) | `rozzy_nlu/products.py` reads the JSON. The data generator, the trained model and the API all use its `id`s |
| App (`mobile/`) | `pnpm run catalogue:sync` copies it into `src/shared/data/catalogue.generated.ts` (the app cannot import a file outside `mobile/`). New shops are seeded from it |

## Fields

| Field | Meaning |
|---|---|
| `id` | Canonical id, lower snake_case (`lal_mirch`). The NLU returns this as `product`. Never rename one that shops already use |
| `name` | Display name in the app (and the name the seeder de-duplicates on, so do not rename it either) |
| `category` | Which units the data generator uses for the product: `grain` `spice` `veg` `liquid` `bottle` `dairy` `dozen` `mombatti` `piece_goods` `packaged` |
| `unit` | Default unit in the app: `kg` `gram` `litre` `dozen` `piece` `packet` `pao`. A product can be sold in any unit of the same family (kg / gram / pao, dozen / piece) |
| `price` | Demo price in rupees per `unit`. The shopkeeper changes it |
| `spokenUnit` | Optional. The unit meant when only a count is said ("2 ande" = 2 piece) |
| `spellings` | Roman Urdu spellings and nicknames. Also become the app aliases |
| `paSpellings` | Optional. Extra Roman Punjabi spellings (a starter list, needs review by a native speaker) |

A spelling must belong to **one** product only, and a bare `mirch` is deliberately not a spelling (lal, hari and shimla differ).

## Changing it

1. Edit `products.json`.
2. App: `cd mobile && pnpm run catalogue:sync`. The Jest test `catalogueMatching.test.ts` fails if you forget.
3. NLU: `python nlu/scripts/generate_data.py`, `python nlu/scripts/train.py`, then `pytest`.
   (`nlu/data/Train_sample.csv` is the first 5,000 rows of `Train.csv`.)
