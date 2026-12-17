/**
 * =====================================================================
 * Department of Health (กรมอนามัย กระทรวงสาธารณสุข) Nutrition Photo Analyzer
 * ระบบวิเคราะห์สารอาหารจากภาพถ่ายอาหารตามหลักกรมอนามัย
 * - หลักจานอาหารสุขภาพ 2:1:1 (ผัก 2 ส่วน : ข้าว-แป้ง 1 ส่วน : เนื้อสัตว์ 1 ส่วน)
 * - ธงโภชนาการไทย และ Thai DRI สำหรับเยาวชนนักกีฬา (อายุ 13–18 ปี)
 * - เกณฑ์หวาน-มัน-เค็ม (6:6:1)
 * - วิเคราะห์ภาพอาหารอัตโนมัติ (Canvas Color-Zone Analysis + ฐานข้อมูลอาหารไทย กรมอนามัย)
 * - รองรับเชื่อมต่อ Gemini Vision API (Optional) สำหรับอ่านชื่ออาหารจากภาพด้วย AI
 * =====================================================================
 */

const NutritionDOH = (() => {
  // ฐานข้อมูลอาหารไทยและคุณค่าทางโภชนาการ อ้างอิงสำนักโภชนาการ กรมอนามัย กระทรวงสาธารณสุข
  const DOH_FOOD_DB = [
    // หมวดข้าว-แป้ง (หน่วย: ทัพพี)
    { id: 'brown_rice', name: 'ข้าวกล้อง', group: 'carb', unit: 'ทัพพี', defaultQty: 2, cal: 80, p: 2, c: 17, f: 0.5, fiber: 1.5, sodium: 5 },
    { id: 'white_rice', name: 'ข้าวสวย', group: 'carb', unit: 'ทัพพี', defaultQty: 2, cal: 80, p: 2, c: 18, f: 0.2, fiber: 0.3, sodium: 5 },
    { id: 'noodle', name: 'เส้นก๋วยเตี๋ยว/บะหมี่', group: 'carb', unit: 'ทัพพี', defaultQty: 2, cal: 85, p: 2, c: 18, f: 0.5, fiber: 0.5, sodium: 80 },
    { id: 'whole_bread', name: 'ขนมปังโฮลวีต', group: 'carb', unit: 'แผ่น', defaultQty: 2, cal: 75, p: 3, c: 13, f: 1, fiber: 2, sodium: 120 },

    // หมวดเนื้อสัตว์/โปรตีน (หน่วย: ช้อนกินข้าว / ฟอง)
    { id: 'grilled_chicken', name: 'อกไก่ย่าง/นึ่งไม่ติดหนัง', group: 'protein', unit: 'ช้อนกินข้าว', defaultQty: 4, cal: 35, p: 7, c: 0, f: 0.8, fiber: 0, sodium: 45 },
    { id: 'boiled_egg', name: 'ไข่ต้ม', group: 'protein', unit: 'ฟอง', defaultQty: 1, cal: 75, p: 7, c: 0.5, f: 5, fiber: 0, sodium: 70 },
    { id: 'steamed_fish', name: 'ปลาทู/ปลานึ่ง', group: 'protein', unit: 'ช้อนกินข้าว', defaultQty: 4, cal: 40, p: 7, c: 0, f: 1.5, fiber: 0, sodium: 55 },
    { id: 'tofu_minced_pork', name: 'ต้มจืดเต้าหู้หมูสับ', group: 'protein', unit: 'ถ้วยเล็ก', defaultQty: 1, cal: 130, p: 12, c: 6, f: 6, fiber: 1.5, sodium: 380 },
    { id: 'kaprao_chicken', name: 'ผัดกะเพราไก่/หมูสับ', group: 'protein', unit: 'ทัพพี', defaultQty: 1.5, cal: 165, p: 14, c: 5, f: 9.5, fiber: 1, sodium: 460 },
    { id: 'fried_chicken', name: 'ไก่ทอด/หมูทอด', group: 'protein', unit: 'ชิ้นกลาง', defaultQty: 1, cal: 240, p: 18, c: 8, f: 15, fiber: 0, sodium: 390 },

    // หมวดผัก (หน่วย: ทัพพี)
    { id: 'stir_veg', name: 'ผัดผักรวม/ผัดผักบุ้งน้ำมันน้อย', group: 'veg', unit: 'ทัพพี', defaultQty: 2, cal: 45, p: 1.5, c: 5, f: 2, fiber: 2.5, sodium: 180 },
    { id: 'fresh_veg', name: 'ผักสด/ผักลวก/สลัดผัก', group: 'veg', unit: 'ทัพพี', defaultQty: 2, cal: 25, p: 1, c: 5, f: 0.2, fiber: 2.8, sodium: 15 },
    { id: 'kaeng_liang', name: 'แกงเลียง/แกงส้มผักรวม', group: 'veg', unit: 'ถ้วยเล็ก', defaultQty: 1, cal: 75, p: 5, c: 11, f: 1, fiber: 3.5, sodium: 420 },

    // หมวดผลไม้และนม (หน่วย: ส่วน / กล่อง)
    { id: 'banana', name: 'กล้วยน้ำว้า', group: 'fruit', unit: 'ผล', defaultQty: 1, cal: 60, p: 0.8, c: 15, f: 0.2, fiber: 2, sodium: 1 },
    { id: 'guava', name: 'ฝรั่ง/ส้ม/แตงโม', group: 'fruit', unit: 'ส่วน (6-8 คำ)', defaultQty: 1, cal: 60, p: 0.5, c: 15, f: 0.1, fiber: 3, sodium: 2 },
    { id: 'milk', name: 'นมจืดพร่องมันเนย', group: 'dairy', unit: 'กล่อง (200 มล.)', defaultQty: 1, cal: 110, p: 7, c: 10, f: 4.5, fiber: 0, sodium: 90 }
  ];

  /** ย่อขนาดและบีบอัดภาพจากไฟล์ให้เหมาะกับการเก็บใน LocalStorage / Google Sheets / Word */
  function compressImageFile(file, maxDim = 900, quality = 0.78) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ภาพได้'));
      reader.onload = ev => {
        const img = new Image();
        img.onerror = () => reject(new Error('ไฟล์ไม่ใช่รูปภาพที่รองรับ'));
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve({
            dataUrl: canvas.toDataURL('image/jpeg', quality),
            width: w,
            height: h,
            canvas
          });
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /**
   * วิเคราะห์องค์ประกอบสีและสัดส่วนอาหารจากภาพถ่ายด้วย Canvas (Client-side Visual Estimator)
   * แยกโซนสีผัก (เขียว/ส้ม-แดงผัก), โซนแป้ง/ข้าว (ขาวครีม/อ่อน), โซนโปรตีน/เนื้อสัตว์ (น้ำตาล/ทอง/ชมพู)
   */
  function analyzePlateImageColors(dataUrl) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const size = 120;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        let vegPixels = 0;
        let carbPixels = 0;
        let proteinPixels = 0;
        let highOilPixels = 0;
        let foodPixels = 0;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i], g = data[i + 1], b = data[i + 2];
          // ข้ามขอบจานสีขาวจ้าหรือพื้นหลังดำสนิท
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const sat = max === 0 ? 0 : (max - min) / max;

          if (lum > 242 && sat < 0.06) continue; // พื้นจานขาว
          if (lum < 22) continue; // เงามืด

          foodPixels++;

          // โซนผักใบเขียว / ผักสีส้มสด (แครอท/มะเขือเทศ)
          if ((g > r * 1.08 && g > b * 1.12 && g > 55) || (r > 180 && g > 75 && g < 165 && b < 85 && sat > 0.45)) {
            vegPixels++;
          }
          // โซนข้าว-แป้ง (สีขาวนวล/ครีม/น้ำตาลอ่อนข้าวกล้อง)
          else if (lum > 165 && sat < 0.26 && r >= b) {
            carbPixels++;
          }
          // โซนเนื้อสัตว์/โปรตีน/ไข่/แกง (สีน้ำตาล/ทอง/เนื้อ)
          else if (r > b * 1.18 && lum >= 55 && lum <= 205) {
            proteinPixels++;
            if (sat > 0.52 && lum > 110 && r > 170 && g > 110 && b < 70) {
              highOilPixels++;
            }
          }
        }

        const total = Math.max(foodPixels, 1);
        const vegPct = Math.round((vegPixels / total) * 100);
        const carbPct = Math.round((carbPixels / total) * 100);
        const proteinPct = Math.round((proteinPixels / total) * 100);
        const sum3 = Math.max(vegPct + carbPct + proteinPct, 1);

        // ปรับสัดส่วนเป็นร้อยละของจานอาหาร 100%
        const normVeg = Math.round((vegPct / sum3) * 100);
        const normCarb = Math.round((carbPct / sum3) * 100);
        const normProt = Math.max(0, 100 - normVeg - normCarb);
        const oilIndex = Math.round((highOilPixels / total) * 100);

        // แนะนำรายการอาหารตั้งต้นจากองค์ประกอบภาพ
        const suggestedIds = [];
        if (normCarb >= 20) suggestedIds.push('brown_rice');
        else suggestedIds.push('white_rice');

        if (oilIndex >= 14) suggestedIds.push('kaprao_chicken');
        else suggestedIds.push('grilled_chicken');

        if (normVeg >= 22) suggestedIds.push('stir_veg');
        else if (normVeg >= 10) suggestedIds.push('fresh_veg');

        if (normProt >= 35) suggestedIds.push('boiled_egg');
        suggestedIds.push('banana');

        resolve({
          vegPct: normVeg,
          carbPct: normCarb,
          proteinPct: normProt,
          oilIndex,
          suggestedIds
        });
      };
      img.onerror = () => resolve({ vegPct: 25, carbPct: 40, proteinPct: 35, oilIndex: 5, suggestedIds: ['brown_rice', 'grilled_chicken', 'stir_veg', 'banana'] });
      img.src = dataUrl;
    });
  }

  /**
   * คำนวณสารอาหารรวมและประเมินตามหลักกรมอนามัย (2:1:1 + ธงโภชนาการ + 6:6:1 สำหรับนักกีฬาเยาวชน)
   */
  function evaluateMealDOH(selectedItems, mealType = 'มื้อกลางวัน') {
    let cal = 0, p = 0, c = 0, f = 0, fiber = 0, sodium = 0;
    const portions = { carb: 0, veg: 0, protein: 0, fruit: 0, dairy: 0 };
    const names = [];

    selectedItems.forEach(entry => {
      const food = DOH_FOOD_DB.find(x => x.id === entry.id);
      if (!food || entry.qty <= 0) return;
      const q = Number(entry.qty);
      cal += food.cal * q;
      p += food.p * q;
      c += food.c * q;
      f += food.f * q;
      fiber += food.fiber * q;
      sodium += food.sodium * q;
      portions[food.group] = (portions[food.group] || 0) + q;
      names.push(`${food.name} (${q} ${food.unit})`);
    });

    cal = Math.round(cal);
    p = Math.round(p);
    c = Math.round(c);
    f = Math.round(f);
    fiber = Number(fiber.toFixed(1));
    sodium = Math.round(sodium);

    // สัดส่วนพลังงาน P : C : F (โปรตีน 4, คาร์บ 4, ไขมัน 9 kcal/g)
    const energyFromMacros = Math.max(p * 4 + c * 4 + f * 9, 1);
    const pPct = Math.round(((p * 4) / energyFromMacros) * 100);
    const cPct = Math.round(((c * 4) / energyFromMacros) * 100);
    const fPct = Math.max(0, 100 - pPct - cPct);

    // ประเมินตามหลักจานสุขภาพ 2:1:1 และธงโภชนาการกรมอนามัย สำหรับนักกีฬาเยาวชน (ม.1-ม.6)
    const advice = [];
    let score = 0;

    // 1. พลังงานต่อมื้อ (มื้อหลักนักกีฬาเยาวชนควรอยู่ราว 550-850 kcal; มื้อว่าง 200-350 kcal)
    const isSnack = mealType.includes('ว่าง');
    if (isSnack) {
      if (cal >= 180 && cal <= 400) {
        score += 25;
        advice.push('พลังงานมื้อว่างเหมาะสมต่อการฟื้นฟูพลังงานก่อน/หลังซ้อม');
      } else {
        score += 12;
        advice.push(cal < 180 ? 'มื้อว่างพลังงานน้อยไป ควรเสริมกล้วยน้ำว้าหรือนมจืด' : 'มื้อว่างพลังงานสูง ควรระวังไขมันและน้ำตาล');
      }
    } else {
      if (cal >= 500 && cal <= 880) {
        score += 25;
        advice.push('พลังงานต่อมื้อเหมาะสมตามเกณฑ์ Thai DRI สำหรับนักกีฬาเยาวชน');
      } else if (cal < 500) {
        score += 12;
        advice.push('พลังงานต่ำกว่าเกณฑ์นักกีฬา ควรเพิ่มข้าวกล้อง 1 ทัพพี หรือผลไม้');
      } else {
        score += 15;
        advice.push('พลังงานค่อนข้างสูง เหมาะกับวันฝึกซ้อมหนัก แต่ควรคุมปริมาณไขมัน');
      }
    }

    // 2. ผัก (หลัก 2:1:1 กรมอนามัย — มื้อหลักควรมีผักอย่างน้อย 1.5 - 2 ทัพพี)
    if (portions.veg >= 1.5) {
      score += 25;
      advice.push('ปริมาณผักผ่านเกณฑ์จานอาหารสุขภาพ 2:1:1 (ใยอาหาร ' + fiber + ' ก.)');
    } else if (portions.veg > 0) {
      score += 12;
      advice.push('ควรเพิ่มผักใบเขียว/ผักหลากสีอีกอย่างน้อย 1 ทัพพี ตามหลัก 2:1:1 กรมอนามัย');
    } else if (!isSnack) {
      advice.push('ไม่พบหมวดผักในมื้อนี้ — ควรเพิ่มผักอย่างน้อย 2 ทัพพี เพื่อวิตามินและเกลือแร่');
    } else {
      score += 20;
    }

    // 3. โปรตีนเพื่อฟื้นฟูกล้ามเนื้อนักกีฬา (ควรได้โปรตีน 15-30% ของพลังงาน หรือ >= 25 ก. ในมื้อหลัก)
    if (p >= (isSnack ? 10 : 25) && pPct >= 15) {
      score += 25;
      advice.push('โปรตีนเพียงพอต่อการเสริมสร้างและซ่อมแซมกล้ามเนื้อนักกีฬา');
    } else {
      score += 10;
      advice.push('โปรตีนยังน้อยสำหรับนักกีฬา ควรเพิ่มไข่ต้ม 1 ฟอง หรืออกไก่/ปลา 2 ช้อนกินข้าว');
    }

    // 4. เกณฑ์ไขมันและโซเดียม (6:6:1 กรมอนามัย: ไขมัน <= 30% ของพลังงาน, โซเดียมไม่เกิน 600-700 มก./มื้อ)
    if (fPct <= 30 && sodium <= 700) {
      score += 25;
      advice.push('ผ่านเกณฑ์ลดหวาน-มัน-เค็ม (6:6:1 กรมอนามัย) ไขมัน ' + fPct + '% โซเดียม ' + sodium + ' มก.');
    } else {
      score += 10;
      if (fPct > 30) advice.push(`สัดส่วนไขมันสูง (${fPct}% > 30%) แนะนำเปลี่ยนจากของทอดเป็นต้ม/นึ่ง/ย่าง`);
      if (sodium > 700) advice.push(`โซเดียมค่อนข้างสูง (${sodium} มก.) ควรลดน้ำจิ้ม/ซอสปรุงรสตามหลัก 6:6:1`);
    }

    let rating = 'ควรปรับสมดุลสารอาหาร';
    let badgeClass = 'badge-red';
    if (score >= 85) {
      rating = 'ดีเยี่ยม (ผ่านเกณฑ์ 2:1:1 กรมอนามัย)';
      badgeClass = 'badge-green';
    } else if (score >= 65) {
      rating = 'เหมาะสม (ปานกลาง)';
      badgeClass = 'badge-blue';
    } else if (score >= 45) {
      rating = 'พอใช้ (ควรปรับเพิ่มผัก/โปรตีน)';
      badgeClass = 'badge-yellow';
    }

    // สัดส่วน 2:1:1 เชิงเปรียบเทียบ
    const plateTotal = Math.max(portions.veg + portions.carb + (portions.protein > 0 ? Math.min(portions.protein, 2.5) : 0), 1);
    const ratioVeg = Math.round((portions.veg / plateTotal) * 4);
    const ratioCarb = Math.round((portions.carb / plateTotal) * 4);
    const ratioProt = Math.max(0, 4 - ratioVeg - ratioCarb);

    return {
      menuText: names.join(' + '),
      calories: cal,
      proteinG: p,
      carbsG: c,
      fatG: f,
      fiberG: fiber,
      sodiumMg: sodium,
      macroPct: { p: pPct, c: cPct, f: fPct },
      portions,
      plateRatioText: `ผัก ${ratioVeg} : ข้าว-แป้ง ${ratioCarb} : เนื้อสัตว์ ${ratioProt} (เกณฑ์กรมอนามัย 2:1:1)`,
      score,
      rating,
      badgeClass,
      adviceText: advice.join(' | ')
    };
  }

  /**
   * (Optional) วิเคราะห์ภาพอาหารด้วย Gemini Vision API หากผู้ใช้ใส่ API Key ไว้ในตั้งค่า
   */
  async function analyzeWithGeminiVision(dataUrl, apiKey) {
    const base64 = dataUrl.split(',')[1];
    const prompt = `คุณคือนักโภชนาการตามหลักกรมอนามัย กระทรวงสาธารณสุข ประเทศไทย
วิเคราะห์ภาพอาหารนี้สำหรับนักกีฬาเยาวชนไทย (ม.1-ม.6) แล้วตอบเป็น JSON เท่านั้นตามโครงสร้างนี้:
{
  "menu": "ชื่อเมนูอาหารภาษาไทยที่เห็นในภาพ",
  "calories": 650,
  "proteinG": 35,
  "carbsG": 75,
  "fatG": 16,
  "plateRatio": "เช่น ผัก 2 : ข้าว-แป้ง 1 : เนื้อสัตว์ 1",
  "dohRating": "ดีเยี่ยม (ผ่านเกณฑ์ 2:1:1 กรมอนามัย) หรือ เหมาะสม (ปานกลาง) หรือ ควรปรับสมดุลสารอาหาร",
  "dohAdvice": "คำแนะนำโภชนาการตามหลัก 2:1:1 และ 6:6:1 ของกรมอนามัย สั้นกระชับ 1-2 ประโยค"
}`;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: 'image/jpeg', data: base64 } }
          ]
        }],
        generationConfig: { responseMimeType: 'application/json' }
      })
    });
    if (!res.ok) {
      throw new Error('Gemini API error: ' + res.status);
    }
    const json = await res.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return JSON.parse(rawText);
  }

  return {
    DOH_FOOD_DB,
    compressImageFile,
    analyzePlateImageColors,
    evaluateMealDOH,
    analyzeWithGeminiVision
  };
})();
