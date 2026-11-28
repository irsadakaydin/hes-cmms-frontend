import { useState, useEffect } from "react";
import { istekAt } from "../lib/api";

/**
 * Ekipman Oluştur sayfasının üst bölümü için üç parça:
 *
 *  - useKonumOzeti       : kategorileri (kök klasörler + alt ağaçtaki ekipman sayısı) ve
 *                          seçili konumun canlı sayaçlarını sunucudan çeker.
 *  - KategoriCubugu      : üstteki kategori çubuğu; "Kategori ekle" ve altta açılan
 *                          paneli aç/kapat düğmesi. Çubuk, panel kapalıyken de görünür.
 *  - KonumSayaclari      : Aşama 1 kartındaki üç canlı sayaç.
 *
 * Hepsi yalnızca okur; kategori eklemeyi sayfa (onKategoriEkle) yapar.
 */

export function useKonumOzeti(santralId, klasorId, yenilemeAnahtari) {
  const [ozet, setOzet] = useState(null); // { kategoriler: [...], secili: {...} }
  const [hata, setHata] = useState(null);

  useEffect(() => {
    if (!santralId) {
      setOzet(null);
      setHata(null);
      return;
    }
    let iptal = false;
    setHata(null);
    const sorgu = klasorId ? `?klasor_id=${encodeURIComponent(klasorId)}` : "";
    istekAt(`/api/v1/santraller/${santralId}/konum-ozeti${sorgu}`)
      .then((sonuc) => {
        if (!iptal) setOzet(sonuc);
      })
      .catch((err) => {
        if (!iptal) setHata(err.message);
      });
    return () => {
      iptal = true;
    };
  }, [santralId, klasorId, yenilemeAnahtari]);

  return { ozet, hata };
}

export function KategoriCubugu({ kategoriler, seciliKokId, onSec, onKategoriEkle, panelAcik, onPanelToggle, panelEtiketi }) {
  const [ekleAcik, setEkleAcik] = useState(false);
  const [yeniAd, setYeniAd] = useState("");
  const [gonderiliyor, setGonderiliyor] = useState(false);
  const [ekleHata, setEkleHata] = useState(null);

  async function ekle() {
    const ad = yeniAd.trim();
    if (!ad || gonderiliyor) return;
    setGonderiliyor(true);
    setEkleHata(null);
    const sonuc = await onKategoriEkle(ad);
    setGonderiliyor(false);
    if (sonuc && sonuc.ok) {
      setYeniAd("");
      setEkleAcik(false);
    } else {
      setEkleHata((sonuc && sonuc.hata) || "Kategori eklenemedi.");
    }
  }

  function vazgec() {
    setEkleAcik(false);
    setYeniAd("");
    setEkleHata(null);
  }

  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
        {kategoriler.map((k) => {
          const secili = k.klasor_id === seciliKokId;
          return (
            <button
              key={k.klasor_id}
              type="button"
              onClick={() => onSec(k)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "7px 14px",
                borderRadius: "10px",
                cursor: "pointer",
                font: "inherit",
                fontSize: "14px",
                border: secili ? "1px solid var(--teal)" : "1px solid var(--line)",
                background: secili ? "var(--teal)" : "var(--surface)",
                color: secili ? "#ffffff" : "var(--ink)",
              }}
            >
              <span style={{ fontWeight: 600 }}>{k.ad}</span>
              <span
                style={{
                  fontSize: "12px",
                  padding: "1px 8px",
                  borderRadius: "999px",
                  background: secili ? "rgba(255,255,255,0.22)" : "var(--paper)",
                  color: secili ? "#ffffff" : "var(--ink-soft)",
                }}
              >
                {Number(k.ekipman_sayisi)}
              </span>
            </button>
          );
        })}

        {!ekleAcik ? (
          <button
            type="button"
            onClick={() => setEkleAcik(true)}
            style={{
              padding: "7px 14px",
              borderRadius: "10px",
              cursor: "pointer",
              font: "inherit",
              fontSize: "14px",
              border: "1px dashed var(--line-strong)",
              background: "transparent",
              color: "var(--ink-soft)",
            }}
          >
            + Kategori ekle
          </button>
        ) : (
          <span style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
            <input
              autoFocus
              value={yeniAd}
              onChange={(e) => setYeniAd(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  ekle();
                } else if (e.key === "Escape") {
                  vazgec();
                }
              }}
              placeholder="Kategori adı"
              style={{ width: "180px" }}
            />
            <button type="button" className="kucukButon" onClick={ekle} disabled={gonderiliyor}>
              Ekle
            </button>
            <button type="button" className="linkButon" onClick={vazgec}>
              Vazgeç
            </button>
          </span>
        )}

        <div style={{ flex: 1 }} />

        <button type="button" className="birincilButon" style={{ width: "auto" }} onClick={onPanelToggle}>
          {panelAcik ? "▴" : "▾"} {panelEtiketi}
        </button>
      </div>
      {ekleHata && (
        <div className="hataKutusu" style={{ marginTop: "8px" }}>
          {ekleHata}
        </div>
      )}
    </div>
  );
}

export function KonumSayaclari({ ozet }) {
  const secili = ozet && ozet.secili ? ozet.secili : null;
  const kartlar = [
    { etiket: "Alt konum", deger: secili ? secili.alt_konum_sayisi : null },
    { etiket: "Ekipman", deger: secili ? secili.ekipman_sayisi : null },
    { etiket: "Aktif bakım planı", deger: secili ? secili.plan_sayisi : null },
  ];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "10px", margin: "10px 0 14px" }}>
      {kartlar.map((k) => (
        <div key={k.etiket} style={{ background: "var(--paper)", borderRadius: "10px", padding: "10px 12px" }}>
          <div style={{ fontSize: "22px", fontWeight: 700 }}>{k.deger == null ? "—" : Number(k.deger)}</div>
          <div className="gorevAlt">{k.etiket}</div>
        </div>
      ))}
    </div>
  );
}
