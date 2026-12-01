import { INDONESIAN_FOODS } from './foods';
import type { NutritionTip } from '../types';

function findFood(id: string) {
  return INDONESIAN_FOODS.find((f) => f.id === id);
}

export function buildNutritionTips(): NutritionTip[] {
  const nasiPutih = findFood('nasi-putih-1');
  const nasiMerah = findFood('nasi-merah');
  const ayamBakar = findFood('ayam-bakar');
  const ayamGeprek = findFood('ayam-geprek');
  const esTehManis = findFood('es-teh-manis');
  const tehTawar = findFood('teh-tawar');
  const ikanNila = findFood('ikan-nila-bakar');
  const sayurBayam = findFood('sayur-bayam');
  const telurRebus = findFood('telur-rebus');
  const telurDadar = findFood('telur-dadar');
  const tempeGoreng = findFood('tempe-goreng');
  const kopiSusu = findFood('kopi-susu-gula-aren');
  const kopiHitam = findFood('kopi-hitam');
  const sayurAsem = findFood('sayur-asem');
  const dadaRebus = findFood('dada-ayam-rebus');

  const tips: NutritionTip[] = [];

  if (nasiPutih && nasiMerah) {
    const diff = nasiPutih.calories - nasiMerah.calories;
    tips.push({
      id: 'tip-nasi-merah',
      title: 'Ganti ke Nasi Merah untuk Kenyang Lebih Lama',
      body: `Menukar ${nasiPutih.name} (${nasiPutih.calories} kkal) dengan ${nasiMerah.name} (${nasiMerah.calories} kkal) menghemat ${diff} kkal sekaligus menambah serat harianmu.`,
      highlight: `Hemat ${diff} kkal`,
    });
  }

  if (ayamBakar && ayamGeprek) {
    const diff = ayamGeprek.calories - ayamBakar.calories;
    tips.push({
      id: 'tip-ayam-bakar',
      title: 'Pilih Lauk Bakar atau Panggang',
      body: `${ayamBakar.name} memberi ${ayamBakar.protein}g protein dengan ${ayamBakar.calories} kkal, lebih ringan ${diff} kkal dibanding ${ayamGeprek.name} (${ayamGeprek.calories} kkal).`,
      highlight: `${ayamBakar.protein}g protein`,
    });
  }

  if (esTehManis && tehTawar) {
    const diff = esTehManis.calories - tehTawar.calories;
    tips.push({
      id: 'tip-teh-tawar',
      title: 'Kurangi Kalori Tersembunyi dari Minuman',
      body: `Segelas ${esTehManis.name} menyumbang ${esTehManis.carbs}g karbo gula (${esTehManis.calories} kkal). Beralih ke ${tehTawar.name} langsung menghemat ${diff} kkal per gelas.`,
      highlight: `Hemat ${diff} kkal`,
    });
  }

  if (ikanNila) {
    tips.push({
      id: 'tip-ikan-nila',
      title: 'Protein Tinggi Tanpa Lemak Berlebih',
      body: `Satu ekor ${ikanNila.name} menyediakan ${ikanNila.protein}g protein dengan hanya ${ikanNila.fat}g lemak (${ikanNila.calories} kkal)—ideal untuk makan siang maupun malam.`,
      highlight: `${ikanNila.protein}g protein`,
    });
  }

  if (sayurBayam) {
    tips.push({
      id: 'tip-sayur-bayam',
      title: 'Awali Makan dengan Sayur Kuah Bening',
      body: `Semangkuk ${sayurBayam.name} hanya ${sayurBayam.calories} kkal dengan ${sayurBayam.fat}g lemak. Membantu menahan nafsu makan sebelum masuk ke menu utama.`,
      highlight: `Hanya ${sayurBayam.calories} kkal`,
    });
  }

  if (telurRebus && telurDadar) {
    const diff = telurDadar.calories - telurRebus.calories;
    tips.push({
      id: 'tip-telur-rebus',
      title: 'Teknik Masak Mengubah Total Kalori',
      body: `${telurRebus.name} (${telurRebus.calories} kkal) punya protein setara ${telurDadar.name} (${telurDadar.calories} kkal), namun lebih rendah ${diff} kkal karena tanpa minyak goreng.`,
      highlight: `Hemat ${diff} kkal`,
    });
  }

  if (kopiSusu && kopiHitam) {
    const diff = kopiSusu.calories - kopiHitam.calories;
    tips.push({
      id: 'tip-kopi-hitam',
      title: 'Nikmati Kafein Tanpa Lonjakan Gula',
      body: `Satu cup ${kopiSusu.name} setara ${kopiSusu.calories} kkal. Jika ingin fokus di sore hari, ${kopiHitam.name} hanya ${kopiHitam.calories} kkal dan menghemat ${diff} kkal.`,
      highlight: `Hemat ${diff} kkal`,
    });
  }

  if (tempeGoreng && sayurAsem) {
    tips.push({
      id: 'tip-tempe-sayur-asem',
      title: 'Kombinasi Nabati Seimbang ala Nusantara',
      body: `Padukan ${tempeGoreng.name} (${tempeGoreng.protein}g protein) dengan ${sayurAsem.name} (${sayurAsem.calories} kkal) untuk asupan serat dan protein nabati yang terjangkau.`,
      highlight: `${tempeGoreng.calories + sayurAsem.calories} kkal total`,
    });
  }

  if (dadaRebus) {
    tips.push({
      id: 'tip-dada-ayam',
      title: 'Maksimalkan Asupan Protein Harian',
      body: `${dadaRebus.name} (${dadaRebus.portion}) mengandung ${dadaRebus.protein}g protein murni dengan hanya ${dadaRebus.calories} kkal, sangat efektif menjaga massa otot.`,
      highlight: `${dadaRebus.protein}g protein`,
    });
  }

  return tips;
}

export function pickRandomTip(excludeId?: string): NutritionTip {
  const all = buildNutritionTips();
  const pool = excludeId ? all.filter((t) => t.id !== excludeId) : all;
  const source = pool.length > 0 ? pool : all;
  const index = Math.floor(Math.random() * source.length);
  return source[index];
}
