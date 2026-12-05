import React, {useEffect, useRef, useState} from "react";

// Tariffe: fino a 3 passeggeri Mercedes E-Class 2 €/km, da 4 passeggeri Mercedes V-Class 2,5 €/km
export const RATES = {e: 2, v: 2.5};
export const MIN_FARE = 0; // tariffa minima in € (0 = nessuna)
export const MAX_PAX_V = 7;

export const PLACES: Record<string, [number, number]> = {
  "Aeroporto di Verona (VRN)": [45.3958, 10.8885],
  "Aeroporto di Bergamo (BGY)": [45.6739, 9.7042],
  "Aeroporto di Milano Malpensa (MXP)": [45.6306, 8.7281],
  "Aeroporto di Milano Linate (LIN)": [45.4451, 9.2767],
  "Aeroporto di Venezia (VCE)": [45.5053, 12.3519],
  "Aeroporto di Treviso (TSF)": [45.6484, 12.1944],
  "Aeroporto di Bologna (BLQ)": [44.5354, 11.2887],
  "Aeroporto di Brescia (VBS)": [45.4289, 10.3306],
  "Aeroporto di Innsbruck (INN)": [47.2602, 11.344],
  "Aeroporto di Monaco (MUC)": [48.3538, 11.7861],
  "Verona, Stazione Porta Nuova": [45.4289, 10.9824],
  "Riva del Garda": [45.8853, 10.8414],
  "Arco": [45.9187, 10.8862],
  "Torbole": [45.8714, 10.8735],
  "Limone sul Garda": [45.8131, 10.7917],
  "Malcesine": [45.7646, 10.8086],
  "Garda": [45.5757, 10.7076],
  "Bardolino": [45.5486, 10.7244],
  "Lazise": [45.5053, 10.7323],
  "Sirmione": [45.4924, 10.6085],
  "Desenzano del Garda": [45.471, 10.5379],
  "Trento": [46.0679, 11.1211],
  "Madonna di Campiglio": [46.2296, 10.8261]
};

export type Quote = {km: number; vehicle: "E-Class" | "V-Class"; rate: number; price: number} | null;

const T = {
  it: {title: "PREZZO DEL TRANSFER", hint: "Inserisci partenza, destinazione e passeggeri per vedere il prezzo.", loading: "Calcolo del percorso…", err: "Non riusciamo a calcolare questo percorso. Invia la richiesta: ti mandiamo il prezzo.", big: "Per più di 7 passeggeri ti inviamo un preventivo su misura.", km: "km", per: "€/km", fixed: "Prezzo a tratta, calcolato sul percorso stradale.", choose: "Veicolo"},
  en: {title: "TRANSFER PRICE", hint: "Enter pickup, destination and passengers to see the price.", loading: "Calculating route…", err: "We can't calculate this route. Send the request and we'll reply with the price.", big: "For more than 7 passengers we'll send you a tailored quote.", km: "km", per: "€/km", fixed: "One-way price, based on the driving route.", choose: "Vehicle"}
} as const;

const point = (v: string) => {
  const p = PLACES[v.trim()];
  return p ? `${p[0]},${p[1]}` : v.trim();
};

export function PriceCalc({formRef, lang, onQuote}: {formRef: React.RefObject<HTMLFormElement>; lang: "it" | "en"; onQuote: (q: Quote) => void}) {
  const t = T[lang];
  const [route, setRoute] = useState({from: "", to: "", pax: 0});
  const [km, setKm] = useState<number | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "ok" | "err">("idle");
  const [forceV, setForceV] = useState(false);
  const timer = useRef<number>();
  const reqId = useRef(0);

  useEffect(() => {
    const f = formRef.current;
    if (!f) return;
    const read = () => {
      const d = new FormData(f);
      setRoute({from: String(d.get("pickup") || ""), to: String(d.get("destination") || ""), pax: Number(d.get("passengers") || 0)});
    };
    f.addEventListener("input", read);
    f.addEventListener("change", read);
    return () => { f.removeEventListener("input", read); f.removeEventListener("change", read); };
  }, [formRef]);

  useEffect(() => {
    window.clearTimeout(timer.current);
    if (route.from.trim().length < 3 || route.to.trim().length < 3) { setState("idle"); setKm(null); return; }
    timer.current = window.setTimeout(async () => {
      const id = ++reqId.current;
      setState("loading");
      try {
        const r = await fetch(`/api/distance?from=${encodeURIComponent(point(route.from))}&to=${encodeURIComponent(point(route.to))}`);
        const j = await r.json();
        if (id !== reqId.current) return;
        if (!r.ok || typeof j.km !== "number") throw new Error();
        setKm(j.km); setState("ok");
      } catch { if (id === reqId.current) { setKm(null); setState("err"); } }
    }, 700);
    return () => window.clearTimeout(timer.current);
  }, [route.from, route.to]);

  const pax = route.pax;
  const tooMany = pax > MAX_PAX_V;
  const useV = pax > 3 || forceV;
  const rate = useV ? RATES.v : RATES.e;
  const price = km != null ? Math.max(MIN_FARE, Math.ceil(km * rate)) : null;
  const quote: Quote = state === "ok" && km != null && pax >= 1 && !tooMany && price != null ? {km, vehicle: useV ? "V-Class" : "E-Class", rate, price} : null;

  useEffect(() => { onQuote(quote); }, [quote?.km, quote?.vehicle, quote?.price]);

  return (
    <div className="fieldWide priceBox" aria-live="polite">
      <datalist id="ntPlaces">{Object.keys(PLACES).map(p => <option key={p} value={p} />)}</datalist>
      <p className="eye">{t.title}</p>
      {tooMany ? <p className="priceMsg">{t.big}</p>
        : state === "loading" ? <p className="priceMsg">{t.loading}</p>
        : state === "err" ? <p className="priceMsg">{t.err}</p>
        : quote ? <>
            <div className="priceRow">
              <strong>€ {quote.price}</strong>
              <span>{quote.km.toLocaleString(lang === "it" ? "it-IT" : "en-GB", {maximumFractionDigits: 0})} {t.km} · {quote.vehicle} · {String(quote.rate).replace(".", lang === "it" ? "," : ".")} {t.per}</span>
            </div>
            <div className="priceCars" role="group" aria-label={t.choose}>
              <button type="button" className={!useV ? "on" : ""} disabled={pax > 3} onClick={() => setForceV(false)}>E-Class · 1–3 pax · {RATES.e} €/km</button>
              <button type="button" className={useV ? "on" : ""} onClick={() => setForceV(true)}>V-Class · 1–7 pax · {String(RATES.v).replace(".", ",")} €/km</button>
            </div>
            <p className="priceNote">{t.fixed}</p>
          </>
        : <p className="priceMsg">{t.hint}</p>}
    </div>
  );
}
