import m01 from "./m01.mjs";
import m02 from "./m02.mjs";
import m12 from "./m12.mjs";
import m13 from "./m13.mjs";
import m14 from "./m14.mjs";
import m18 from "./m18.mjs";
import m20 from "./m20.mjs";

export const PRODUCTIONS = [m01, m02, m12, m13, m14, m18, m20];
export const BY_ID = Object.fromEntries(
  PRODUCTIONS.map((production) => [production.id, production]),
);
