import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import { istekAt, tokenAl, yoneticiMi, platformAdminMi } from "../lib/api";
import UstBar from "../components/UstBar";

const PERIYOT_ETIKETLERI = {
  GUNLUK: "Günlük",
  HAFTALIK: "Haftalık",
  AYLIK: "Aylık",
  UC_AYLIK: "3 Ayda Bir",
  ALTI_AYLIK: "6 Ayda Bir",
  YILLIK: "Yıllık",
  IKI_YILLIK: "2 Yılda Bir",
  UC_YILLIK: "3 Yılda Bir",
  BES_YILLIK: "5 Yılda Bir",
  ON_YILLIK: "10 Yılda Bir",
};

function bosForm() {
  return {
    santral_id: "",
    ekipman_id: "",
    sablon_id: "",
    periyot: "AYLIK",
    baslangic_tarihi: "",
    sorumlu_kullanici_idleri: [],
  };
}

export default function BakimPlaniOlusturSayfasi() {
  const router = useRouter();
  const platformAdmin = typeof window !== "undefined" ? platformAdminMi() : false;

  const [santraller, setSantraller] = useState(null);
  const [holdingler, setHoldingler] = useState(null);
  const [seciliHoldingId, setSeciliHoldingId] = useState("");
  const [ekipmanlar, setEkipmanlar] = useState(null);
  const [ekipmanSablonlari, setEkipmanSablonlari] = useState(null);
  const [tumSablonlar, setTumSablonlar] = useState(null); // eski tip-bazlı yedek eşleştirme için
  const [atanabilirKullanicilar, setAtanabilirKullanicilar] = useState(null);
  const [hata, setHata] = useState(null);
  const [bilgi, setBilgi] = useState(null);
  const [gonderiliyor, setGonderiliyor] = useState(false);
  const [taslak, setTaslak] = useState(bosForm());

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

  const santralSecildi = useCallback(
    async (santral_id) => {
      setTaslak((t) => ({ ...bosForm(), santral_id }));
      setEkipmanlar(null);
      setTumSablonlar(null);
      setAtanabilirKullanicilar(null);
      setEkipmanSablonlari(null);
      if (!santral_id) return;

      try {
        const santral = santraller.find((s) => s.santral_id === santral_id);
        const [e, sb, ak] = await Promise.all([
          istekAt(`/api/v1/santraller/${santral_id}/ekipmanlar`),
          istekAt(`/api/v1/bakim-sablonlari?isletme_id=${santral.isletme_id}&santral_id=${santral_id}`),
          istekAt(`/api/v1/santraller/${santral_id}/atanabilir-kullanicilar`),
        ]);
        setEkipmanlar(e.veri);
        setTumSablonlar(sb.veri);
        setAtanabilirKullanicilar(ak.veri);
        // Taze yüklenen listeleri çağırana da veriyoruz: çağıran, state'in yeniden
        // çizilmesini beklemeden (eski/boş state'i görmeden) bunları kullanabilsin.
        return { ekipmanlar: e.veri, tumSablonlar: sb.veri };
      } catch (err) {
        setHata(err.message);
      }
    },
    [santraller]
  );

  // Bakım Şablonları'na "bu ekipman için şablon yok" bağlantısıyla gidip
  // geri dönüldüğünde — santral, ekipman ve (yeni oluşturulan/seçilen)
  // şablon URL'den okunup form kaldığı yerden otomatik tamamlanır.
  const [geriDonusdenGeldi, setGeriDonusdenGeldi] = useState(false);
  useEffect(() => {
    if (!router.isReady || !santraller || geriDonusdenGeldi) return;
    const { santral_id, ekipman_id, sablon_id } = router.query;
    if (!santral_id) return;
    setGeriDonusdenGeldi(true);
    (async () => {
      const taze = await santralSecildi(santral_id);
      if (ekipman_id && taze) {
        await ekipmanSecildiRef.current(ekipman_id, sablon_id, taze);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, santraller, geriDonusdenGeldi]);

  // Ekipman seçildiğinde: o ekipman bir klasöre bağlıysa (yeni akış), o
  // klasörün altındaki TÜM periyot yapraklarındaki şablonları getirir —
  // eşleşme kimlik (ID) bazlıdır, yazım hatası olamaz. Ekipmanın klasör
  // bağlantısı yoksa (eski kayıt), eski "Ekipman Tipi" metin eşleştirmesine
  // düşer.
  async function ekipmanSecildi(ekipmanId, oncedenSecilecekSablonId, taze) {
    setTaslak((t) => ({ ...t, ekipman_id: ekipmanId, sablon_id: "" }));
    setEkipmanSablonlari(null);
    if (!ekipmanId) return;
    // Geri dönüşte state henüz yeniden çizilmemiş olabilir; bu yüzden çağıranın
    // verdiği taze listeler varsa önce onlar kullanılır.
    const ekipmanListesi = taze ? taze.ekipmanlar : ekipmanlar;
    const sablonListesi = taze ? taze.tumSablonlar : tumSablonlar;
    const ek = (ekipmanListesi || []).find((e) => e.ekipman_id === ekipmanId);
    if (ek && ek.klasor_id) {
      try {
        const veri = await istekAt(`/api/v1/klasorler/${ek.klasor_id}/sablonlar-alt-agacta`);
        setEkipmanSablonlari(veri.veri);
        if (oncedenSecilecekSablonId) {
          const eslesen = veri.veri.find((s) => s.sablon_id === oncedenSecilecekSablonId);
          if (eslesen) {
            setTaslak((t) => ({ ...t, sablon_id: eslesen.sablon_id, periyot: eslesen.periyot_tipi }));
          }
        }
      } catch (err) {
        setHata(err.message);
      }
    } else {
      // Eski (klasöre bağlı olmayan) ekipman — tip bazlı yedek eşleştirme
      const eslesenler = (sablonListesi || []).filter((sb) => ek && sb.ekipman_tipi === ek.tip);
      setEkipmanSablonlari(eslesenler);
      if (oncedenSecilecekSablonId) {
        const eslesen = eslesenler.find((s) => s.sablon_id === oncedenSecilecekSablonId);
        if (eslesen) {
          setTaslak((t) => ({ ...t, sablon_id: eslesen.sablon_id, periyot: eslesen.periyot_tipi }));
        }
      }
    }
  }
  const ekipmanSecildiRef = useRef(ekipmanSecildi);
  ekipmanSecildiRef.current = ekipmanSecildi;

  function sablonSecildi(sablonId) {
    const sb = (ekipmanSablonlari || []).find((s) => s.sablon_id === sablonId);
    setTaslak((t) => ({ ...t, sablon_id: sablonId, periyot: sb ? sb.periyot_tipi : t.periyot }));
  }

  function sorumluSecimiDegistir(kullaniciId) {
    setTaslak((t) => ({
      ...t,
      sorumlu_kullanici_idleri: t.sorumlu_kullanici_idleri.includes(kullaniciId)
        ? t.sorumlu_kullanici_idleri.filter((id) => id !== kullaniciId)
        : [...t.sorumlu_kullanici_idleri, kullaniciId],
    }));
  }

  async function planEkle(e) {
    e.preventDefault();
    setHata(null);
    setBilgi(null);
    if (taslak.sorumlu_kullanici_idleri.length === 0) {
      setHata("En az bir sorumlu kullanıcı seçmelisiniz.");
      return;
    }
    setGonderiliyor(true);
    try {
      const { santral_id, ...gonderilecek } = taslak;
      await istekAt(`/api/v1/santraller/${santral_id}/bakim-planlari`, {
        method: "POST",
        body: JSON.stringify(gonderilecek),
      });
      setBilgi("Bakım planı oluşturuldu.");
      setTaslak({ ...bosForm(), santral_id });
      setEkipmanSablonlari(null);
    } catch (err) {
      setHata(err.message);
    } finally {
      setGonderiliyor(false);
    }
  }

  const gosterilecekSantraller = platformAdmin
    ? (santraller || []).filter((s) => s.isletme_id === seciliHoldingId)
    : santraller;

  return (
    <>
      <Head>
        <title>Bakım Planı Oluştur — HES CMMS</title>
      </Head>
      <div className="sayfa">
        <UstBar />
        <div className="icerik">
          <div className="bolumBaslik">
            <h2>Bakım Planı Oluştur</h2>
          </div>

          {hata && <div className="hataKutusu">{hata}</div>}
          {bilgi && <div className="basariliKutu">{bilgi}</div>}
          {!santraller && !hata && <div className="yukleniyor">Yükleniyor…</div>}

          {santraller && (
            <form onSubmit={planEkle} className="yonetimFormu">
              {platformAdmin && (
                <div className="alan">
                  <label>Holding</label>
                  <select
                    required
                    value={seciliHoldingId}
                    onChange={(e) => {
                      setSeciliHoldingId(e.target.value);
                      santralSecildi("");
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
                <div className="alan">
                  <label>Santral</label>
                  <select required value={taslak.santral_id} onChange={(e) => santralSecildi(e.target.value)}>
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

              {taslak.santral_id && (
                <>
                  <div className="alan">
                    <label>Ekipman — daha önce oluşturulmuş kayıtlardan seçin</label>
                    <select required value={taslak.ekipman_id} onChange={(e) => ekipmanSecildi(e.target.value)}>
                      <option value="">Seçin…</option>
                      {ekipmanlar &&
                        ekipmanlar.map((ek) => (
                          <option key={ek.ekipman_id} value={ek.ekipman_id}>
                            {ek.unite_no ? `${ek.unite_no} ` : ""}
                            {ek.ad} - ({ek.tip})
                          </option>
                        ))}
                    </select>
                    {ekipmanlar && ekipmanlar.length === 0 && (
                      <div className="kutuphaneBosUyari">
                        Bu santralde henüz ekipman yok — önce{" "}
                        <a href="/ekipman-olustur">Ekipman Oluştur</a>'dan ekleyin.
                      </div>
                    )}
                  </div>

                  {taslak.ekipman_id && (
                    <div className="alan">
                      <label>Bakım şablonu — bu ekipmana ait şablon(lar)</label>
                      <select required value={taslak.sablon_id} onChange={(e) => sablonSecildi(e.target.value)}>
                        <option value="">Seçin…</option>
                        {(ekipmanSablonlari || []).map((sb) => (
                          <option key={sb.sablon_id} value={sb.sablon_id}>
                            {sb.ad} ({PERIYOT_ETIKETLERI[sb.periyot_tipi] || sb.periyot_tipi})
                          </option>
                        ))}
                      </select>
                      {ekipmanSablonlari && ekipmanSablonlari.length === 0 && (
                        <div className="kutuphaneBosUyari">
                          Bu ekipman için henüz bir bakım şablonu yok —{" "}
                          <a
                            href={`/sablonlar?santral_id=${taslak.santral_id}&ekipman_id=${taslak.ekipman_id}&donus=${encodeURIComponent(
                              `/bakim-plani-olustur?santral_id=${taslak.santral_id}&ekipman_id=${taslak.ekipman_id}`
                            )}`}
                          >
                            Bakım Şablonları
                          </a>
                          'ndan bu ekipmanı seçerek yükleyin — kaydedince buraya geri dönebilirsiniz.
                        </div>
                      )}
                    </div>
                  )}

                  <div className="alan">
                    <label>Periyot — seçtiğiniz şablona göre otomatik dolar</label>
                    <select value={taslak.periyot} disabled>
                      {Object.entries(PERIYOT_ETIKETLERI).map(([deger, etiket]) => (
                        <option key={deger} value={deger}>
                          {etiket}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="alan">
                    <label>Başlangıç tarihi</label>
                    <input
                      required
                      type="date"
                      value={taslak.baslangic_tarihi}
                      onChange={(e) => setTaslak({ ...taslak, baslangic_tarihi: e.target.value })}
                    />
                  </div>

                  <div className="alan">
                    <label>Sorumlu kullanıcı(lar) — birden fazla seçebilirsiniz</label>
                    <div className="aliciListesi">
                      {atanabilirKullanicilar &&
                        atanabilirKullanicilar.map((k) => (
                          <label key={k.kullanici_id} className="aliciSatiri">
                            <input
                              type="checkbox"
                              checked={taslak.sorumlu_kullanici_idleri.includes(k.kullanici_id)}
                              onChange={() => sorumluSecimiDegistir(k.kullanici_id)}
                            />
                            {k.ad_soyad}
                          </label>
                        ))}
                    </div>
                  </div>

                  <button className="birincilButon" type="submit" disabled={gonderiliyor}>
                    {gonderiliyor ? "Oluşturuluyor…" : "Planı Oluştur"}
                  </button>
                </>
              )}
            </form>
          )}
        </div>
      </div>
    </>
  );
}
