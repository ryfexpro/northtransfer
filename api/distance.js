const UA = "NorthTransfer/1.0 (book@northtransfer.it)";
const isCoord = (s) => /^-?\d{1,2}(\.\d+)?,-?\d{1,3}(\.\d+)?$/.test(s);

async function geocode(q) {
  if (isCoord(q)) { const [lat, lon] = q.split(",").map(Number); return {lat, lon}; }
  const u = "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=it,at,de,ch,fr,si,sm&q=" + encodeURIComponent(q);
  const r = await fetch(u, {headers: {"User-Agent": UA, "Accept-Language": "it"}});
  if (!r.ok) throw new Error("geocode");
  const j = await r.json();
  if (!j[0]) throw new Error("notfound");
  return {lat: Number(j[0].lat), lon: Number(j[0].lon)};
}

export default async function handler(req, res) {
  const from = String(req.query.from || "").trim().slice(0, 200);
  const to = String(req.query.to || "").trim().slice(0, 200);
  if (from.length < 3 || to.length < 3) return res.status(400).json({error: "missing"});
  try {
    const [a, b] = await Promise.all([geocode(from), geocode(to)]);
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=false`, {headers: {"User-Agent": UA}});
    const j = await r.json();
    if (!r.ok || j.code !== "Ok" || !j.routes?.[0]) throw new Error("route");
    const km = Math.round(j.routes[0].distance / 100) / 10;
    res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=604800");
    return res.status(200).json({km, minutes: Math.round(j.routes[0].duration / 60)});
  } catch (e) {
    return res.status(e.message === "notfound" ? 404 : 502).json({error: e.message || "error"});
  }
}
