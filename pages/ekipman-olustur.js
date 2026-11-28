import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import { istekAt, tokenAl, yoneticiMi, platformAdminMi } from "../lib/api";
import UstBar from "../components/UstBar";
import EkipmanKlasorAgaci from "../components/EkipmanKlasorAgaci";
import EkipmanAgaciListesi from "../components/EkipmanAgaciListesi";
import { useKonumOzeti, KategoriCubugu, KonumSayaclari } from "../components/EkipmanKonumOzeti";

function bosForm() {
  return { santral_id: "", ad: "", tip: "", unite_no: "", seri_no: "", uretici: "", kurulum_tarihi: "", konum_notu: "", klasor_id: "" };
}

function AsamaRozeti({ metin }) {
  return (
    <span
      style={{
        fontSize: "12px",
        fontWeight: 600,
        padding: "3px 10px",
        borderRadius: "999px",
        background: "var(--green-soft)",
        color: "var(--green)",
      }}
    >
      {metin}
    </span>
  );
}

function KartBasligi({ baslik, rozet }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
      <h3 style={{ margin: 0 }}>{baslik}</h3>
      <AsamaRozeti metin={rozet} />
    </div>
  );
}

export default function EkipmanOlusturSayfasi() {
  const router = useRouter();
  const platformAdmin = typeof window !== "undefined" ? platformAdminMi() : false;

  const [santraller, setSantraller] = useState(null);
  const [holdingler, setHoldingler] = useState(null);
  const [seciliHoldingId, setSeciliHoldingId] = useState("");
  const [hata, setHata] = useState(null);
  const [bilgi, setBilgi] = useState(null);
  const [gonderiliyor, setGonderiliyor] = useState(false);
  const [taslak, setTaslak] = useState(bosForm());
  const [klasorYolu, setKlasorYolu] = useState("");
  // Seçili klasörün kökten kendisine kadar olan zinciri ({klasor_id, ad}) — üstteki
  // kategori çubuğunda hangi kategorinin seçili olduğunu göstermek için.
  const [yolDizisi, setYolDizisi] = useState([]);
  // Şablondaki gibi: kategori çubuğu hep görünür, ekipman ekleme düzeni tıklanınca
  // çubuğun ALTINDA açılır/kapanır.
  const [panelAcik, setPanelAcik] = useState(false);
  // Kategori eklenince klasör ağacını yeniden çekmek (yeniden kurmak) için.
  const [agacAnahtari, setAgacAnahtari] = useState(0);
  // Bu oturumda (sayfa açıkken) eklenen ekipmanların kısa listesi ve ad kutusuna
  // odak dönmesi için referans — art arda ekipman eklemeyi kolaylaştırır.
  const [eklenenler, setEklenenler] = useState([]);
  const adKutusuRef = useRef(null);
  // Bu santralde zaten kayıtlı ekipman tipleri — "Tip" kutusunda öneri olarak çıkar;
  // şablonlar ve karekod eşleşmeleri tipi BİREBİR karşılaştırdığı için yazım
  // farklarını azaltır. Yüklenemezse sessizce boş kalır (serbest yazım yine çalışır).
  const [tipOnerileri, setTipOnerileri] = useState([]);

  const { ozet, hata: ozetHata } = useKonumOzeti(taslak.santral_id, taslak.klasor_id, eklenenler.length + agacAnahtari);

  useEffect(() => {
    if (!tokenAl()) {
      router.replace("/");
      return;
    }
    if (!yoneticiMi()) {
      router.replace("/gorevler");
      return;
    }
    const istekler = [istekAt("/api/v1/santraller")];
    if (platformAdminMi()) istekler.push(istekAt("/api/v1/isletmeler"));
    Promise.all(istekler)
      .then(([s, h]) => {
        setSantraller(s.veri);
        if (h) setHoldingler(h.veri);
      })
      .catch((err) => setHata(err.message));
  }, [router]);

  useEffect(() => {
    if (!taslak.santral_id) {
      setTipOnerileri([]);
      return;
    }
    let iptal = false;
    istekAt(`/api/v1/santraller/${taslak.santral_id}/ekipmanlar`)
      .then((sonuc) => {
        if (iptal) return;
        const benzersiz = [...new Set((sonuc.veri || []).map((ek) => ek.tip).filter(Boolean))];
        setTipOnerileri(benzersiz.sort((a, b) => a.localeCompare(b, "tr-TR")));
      })
      .catch(() => {
        if (!iptal) setTipOnerileri([]);
      });
    return () => {
      iptal = true;
    };
  }, [taslak.santral_id, eklenenler.length]);

  // Konum seçimi — hem klasör ağacından hem kategori çubuğundan aynı yoldan geçer.
  async function konumSecildi(k) {
    setTaslak((t) => ({ ...t, klasor_id: k.klasor_id }));
    setPanelAcik(true);
    try {
      const yol = await istekAt(`/api/v1/klasorler/${k.klasor_id}/yol`);
      setYolDizisi(yol.veri);
      setKlasorYolu(yol.veri.map((y) => y.ad).join(" > "));
    } catch {
      setYolDizisi([{ klasor_id: k.klasor_id, ad: k.ad }]);
      setKlasorYolu(k.ad);
    }
  }

  // Yeni kategori = santralin köküne yeni klasör (klasör ağacındaki "Yeni Klasör Ekle"
  // ile aynı uç nokta). Başarılıysa ağaç ve çubuk yeniden çekilir.
  async function kategoriEkle(ad) {
    try {
      await istekAt(`/api/v1/santraller/${taslak.santral_id}/klasorler`, {
        method: "POST",
        body: JSON.stringify({ ust_klasor_id: null, ad, periyot_tipi: null }),
      });
      setAgacAnahtari((n) => n + 1);
      return { ok: true };
    } catch (err) {
      return { ok: false, hata: err.message };
    }
  }

  function santralVeKonumuSifirla() {
    setKlasorYolu("");
    setYolDizisi([]);
    setEklenenler([]);
    setPanelAcik(false);
  }

  async function ekipmanEkle(e) {
    e.preventDefault();
    setHata(null);
    setBilgi(null);
    setGonderiliyor(true);
    try {
      const { santral_id, ...gonderilecek } = taslak;
      const yeni = await istekAt(`/api/v1/santraller/${santral_id}/ekipmanlar`, {
        method: "POST",
        body: JSON.stringify(gonderilecek),
      });
      setBilgi(`"${yeni.ad}" ekipmanı oluşturuldu — aynı konuma yeni bir ekipman ekleyebilirsiniz.`);
      setEklenenler((liste) => [
        ...liste,
        { anahtar: yeni.ekipman_id || `${Date.now()}-${liste.length}`, ad: yeni.ad, tip: gonderilecek.tip, konum: klasorYolu },
      ]);
      // Klasör konumu, Ünite No ve Üretici korunur (art arda ekleme için);
      // ad, tip, seri no, kurulum tarihi ve konum notu her ekipmana özgü olduğu için temizlenir.
      setTaslak((t) => ({ ...bosForm(), santral_id, klasor_id: t.klasor_id, unite_no: t.unite_no, uretici: t.uretici }));
      if (adKutusuRef.current) adKutusuRef.current.focus();
    } catch (err) {
      setHata(err.message);
    } finally {
      setGonderiliyor(false);
    }
  }

  const gosterilecekSantraller = platformAdmin
    ? (santraller || []).filter((s) => s.isletme_id === seciliHoldingId)
    : santraller;

  const seciliKokId = yolDizisi.length > 0 ? yolDizisi[0].klasor_id : null;
  const kokEtiketi = klasorYolu ? klasorYolu.split(" > ").pop() : "";
  const panelEtiketi = taslak.klasor_id ? "Bu konuma ekipman ekle" : "Ekipman ekle";

  return (
    <>
      <Head>
        <title>Ekipman Oluştur — HES CMMS</title>
      </Head>
      <div className="sayfa">
        <UstBar />
        <div className="icerik">
          <div className="bolumBaslik">
            <h2>Ekipman Oluştur</h2>
          </div>

          {hata && <div className="hataKutusu">{hata}</div>}
          {bilgi && <div className="basariliKutu">{bilgi}</div>}
          {!santraller && !hata && <div className="yukleniyor">Yükleniyor…</div>}

          {santraller && (
            <div className="yonetimFormu">
              {platformAdmin && (
                <div className="alan">
                  <label>Holding</label>
                  <select
                    value={seciliHoldingId}
                    onChange={(e) => {
                      setSeciliHoldingId(e.target.value);
                      setTaslak({ ...taslak, santral_id: "" });
                      santralVeKonumuSifirla();
                    }}
                  >
                    <option value="">Seçin…</option>
                    {holdingler &&
                      holdingler.map((h) => (
                        <option key={h.isletme_id} value={h.isletme_id}>
                          {h.ad}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              {(!platformAdmin || seciliHoldingId) && (
                <div className="alan" style={{ marginBottom: 0 }}>
                  <label>Santral</label>
                  <select
                    value={taslak.santral_id}
                    onChange={(e) => {
                      setTaslak({ ...taslak, santral_id: e.target.value, klasor_id: "" });
                      santralVeKonumuSifirla();
                    }}
                  >
                    <option value="">Seçin…</option>
                    {gosterilecekSantraller &&
                      gosterilecekSantraller.map((s) => (
                        <option key={s.santral_id} value={s.santral_id}>
                          {s.ad} {s.isletme_adi ? `(${s.isletme_adi})` : ""}
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {santraller && taslak.santral_id && (
            <div style={{ marginTop: "14px" }}>
              <KategoriCubugu
                kategoriler={ozet ? ozet.kategoriler : []}
                seciliKokId={seciliKokId}
                onSec={konumSecildi}
                onKategoriEkle={kategoriEkle}
                panelAcik={panelAcik}
                onPanelToggle={() => setPanelAcik((a) => !a)}
                panelEtiketi={panelEtiketi}
              />
              {ozetHata && (
                <div className="kutuphaneBosUyari" style={{ marginTop: "8px" }}>
                  Kategori çubuğu ve sayaçlar yüklenemedi: {ozetHata}
                </div>
              )}
            </div>
          )}

          {santraller && taslak.santral_id && panelAcik && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
                gap: "14px",
                alignItems: "start",
                marginTop: "14px",
              }}
            >
              <form onSubmit={ekipmanEkle} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div className="yonetimFormu" style={{ marginBottom: 0 }}>
                  <KartBasligi baslik="Ekipman konumu" rozet="Aşama 1 / 4" />
                  <div className="gorevAlt">Kategori çubuğundan ya da aşağıdaki klasör ağacından konumu seçin.</div>
                  <KonumSayaclari ozet={ozet} />
                  <div className="alan" style={{ marginBottom: 0 }}>
                    <label>
                      Klasör konumu (isteğe bağlı) — bu ekipmanın klasör ağacındaki yerini seçin.
                      {klasorYolu && <strong> Seçili: {klasorYolu}</strong>}
                    </label>
                    <EkipmanKlasorAgaci
                      key={agacAnahtari}
                      santralId={taslak.santral_id}
                      santralAdi={(gosterilecekSantraller || []).find((s) => s.santral_id === taslak.santral_id)?.ad}
                      seciliKlasorId={taslak.klasor_id}
                      klasorEklenebilir
                      onSecim={konumSecildi}
                    />
                  </div>
                </div>

                <div className="yonetimFormu" style={{ marginBottom: 0 }}>
                  <KartBasligi baslik="Ekipman ekle" rozet="Aşama 2 / 4" />
                  <div className="alan">
                    <label>Ünite No (isteğe bağlı)</label>
                    <input
                      value={taslak.unite_no}
                      onChange={(e) => setTaslak({ ...taslak, unite_no: e.target.value })}
                      placeholder="Ör. Ünite 1"
                    />
                  </div>
                  <div className="alan">
                    <label>Ekipman adı</label>
                    <input
                      required
                      ref={adKutusuRef}
                      value={taslak.ad}
                      onChange={(e) => setTaslak({ ...taslak, ad: e.target.value })}
                      placeholder="Ör. Türbin 2"
                    />
                  </div>
                  <div className="alan">
                    <label>Tip</label>
                    <input
                      required
                      list="ekipman-tipi-onerileri"
                      value={taslak.tip}
                      onChange={(e) => setTaslak({ ...taslak, tip: e.target.value })}
                      placeholder="Ör. Francis Türbin"
                    />
                    <datalist id="ekipman-tipi-onerileri">
                      {tipOnerileri.map((tip) => (
                        <option key={tip} value={tip} />
                      ))}
                    </datalist>
                    {tipOnerileri.length > 0 && (
                      <div className="gorevAlt" style={{ marginTop: "4px" }}>
                        Şablon ve karekod eşleşmeleri için mümkünse listedeki mevcut tiplerden seçin.
                      </div>
                    )}
                  </div>
                  <div className="alan">
                    <label>Seri no (isteğe bağlı)</label>
                    <input value={taslak.seri_no} onChange={(e) => setTaslak({ ...taslak, seri_no: e.target.value })} />
                  </div>
                  <div className="alan">
                    <label>Üretici (isteğe bağlı)</label>
                    <input value={taslak.uretici} onChange={(e) => setTaslak({ ...taslak, uretici: e.target.value })} />
                  </div>
                  <div className="alan">
                    <label>Kurulum tarihi (isteğe bağlı)</label>
                    <input
                      type="date"
                      value={taslak.kurulum_tarihi}
                      onChange={(e) => setTaslak({ ...taslak, kurulum_tarihi: e.target.value })}
                    />
                  </div>
                  <div className="alan">
                    <label>Konum notu (isteğe bağlı)</label>
                    <input
                      value={taslak.konum_notu}
                      onChange={(e) => setTaslak({ ...taslak, konum_notu: e.target.value })}
                      placeholder="Ör. Santral Binası Kat -1"
                    />
                  </div>
                  {!taslak.klasor_id && (
                    <div className="kutuphaneBosUyari" style={{ marginBottom: "10px" }}>
                      ⚠ Klasör konumu seçilmedi — bu ekipman bir klasöre bağlı olmayacak ve ona bakım şablonu bağlanamayacak.
                    </div>
                  )}
                  <button className="birincilButon" type="submit" disabled={gonderiliyor}>
                    {gonderiliyor ? "Oluşturuluyor…" : "Ekipmanı Oluştur"}
                  </button>
                  <div className="gorevAlt" style={{ marginTop: "6px" }}>
                    Oluşturduktan sonra konum korunur; hemen yeni bir ekipman ekleyebilirsiniz.
                  </div>
                  {eklenenler.length > 0 && (
                    <div className="alan" style={{ marginTop: "14px", marginBottom: 0 }}>
                      <label>Bu oturumda eklenenler ({eklenenler.length})</label>
                      {eklenenler.map((eklenen) => (
                        <div className="satirKart" key={eklenen.anahtar}>
                          <strong>{eklenen.ad}</strong>
                          <div className="gorevAlt">
                            {eklenen.tip}
                            {eklenen.konum ? ` · ${eklenen.konum}` : ""}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="yonetimFormu" style={{ marginBottom: 0 }}>
                  <KartBasligi baslik="Bakım periyodu ve şablon" rozet="Aşama 3–4 / 4" />
                  <div className="gorevAlt">
                    Ekipmanı oluşturduktan sonra sağdaki listeden ekipmana tıklayın: mevcut bakım planları açılır.
                    Yeni bir bakım planı (şablon, periyot, başlangıç tarihi, sorumlu) eklemek için açılan bölümdeki
                    "+ Bu ekipman için bakım planı oluştur" bağlantısını kullanın.
                  </div>
                </div>
              </form>

              <div className="yonetimFormu" style={{ marginBottom: 0 }}>
                <EkipmanAgaciListesi
                  santralId={taslak.santral_id}
                  klasorId={taslak.klasor_id || ""}
                  kokEtiketi={kokEtiketi}
                  yenilemeAnahtari={eklenenler.length}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
