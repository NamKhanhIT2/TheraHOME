// Nhan webhook don hang tu Pancake POS va xep don SAN (Shopee / TikTok) vao
// tab "Kich hoat" cua web admin, cho CSKH duyet.
//
// Vi sao ton tai: Shopee KHONG tra so dien thoai that cua khach
// (bill_phone_number = '0***', do thuc te tu POS 2026-12-13), nen khach hang
// Shopee khong the kich hoat app bang SDT. Ho kich hoat bang MA DON.
//
// Cau hinh phia Pancake: Cau hinh > Ung dung > Webhook/API, tab "Webhook URL",
// loai du lieu "orders", kem mot header bi mat trung voi PANCAKE_WEBHOOK_SECRET.
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Dat tay trong Supabase > Edge Functions > Secrets, va dat cung gia tri do
// vao o Header ben Pancake. Chua dat thi tu choi moi request, khong bao gio
// bo qua buoc xac minh.
const WEBHOOK_SECRET = Deno.env.get("PANCAKE_WEBHOOK_SECRET");
const SECRET_HEADER = "x-therahome-secret";

// Moi don deu vao chuong trinh nay, giong het shopify-order-webhook: danh muc
// that chi co TheraNECK+ tuong ung mot lo trinh cua app.
const DEFAULT_PRODUCT_ID = "neck-plus";

// Do duoc tren du lieu that cua shop 1022092290 ngay 2026-12-13:
//   -3  -> id dang '251231EXAMPLE1'      (Shopee)
//   -9  -> id dang '576000000000000000'  (TikTok)
// Co y chi liet ke san DA KIEM CHUNG. Ma la khac (-2, -4, -16, -17, -20...)
// bi bo qua va ghi log, thay vi doan bua roi cap quyen nham.
const SAN_THEO_MA: Record<string, string> = { "-3": "shopee", "-9": "tiktok" };

interface PancakeOrder {
  id?: unknown;                 // Voi don san, day CHINH LA ma don tren san.
  system_id?: unknown;          // So noi bo cua Pancake, khong phai ma don.
  marketplace_id?: unknown;
  status?: unknown;
}

// So sanh khong lo thoi gian, de khong ro ri do dai/noi dung khoa bi mat.
function bangNhauAnToan(a: string, b: string): boolean {
  const ba = new TextEncoder().encode(a);
  const bb = new TextEncoder().encode(b);
  if (ba.length !== bb.length) return false;
  let khac = 0;
  for (let i = 0; i < ba.length; i++) khac |= ba[i] ^ bb[i];
  return khac === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405 });
  }

  if (!WEBHOOK_SECRET) {
    console.error("PANCAKE_WEBHOOK_SECRET chua duoc dat");
    return new Response(JSON.stringify({ error: "Webhook not configured" }), { status: 500 });
  }

  const guiKem = req.headers.get(SECRET_HEADER) ?? "";
  if (!bangNhauAnToan(guiKem, WEBHOOK_SECRET)) {
    // Day la thu duy nhat ngan nguoi la POST mot don gia de tu cap quyen vao app.
    return new Response(JSON.stringify({ error: "Invalid secret" }), { status: 401 });
  }

  let than: Record<string, unknown>;
  try {
    than = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), { status: 400 });
  }

  // Pancake co the boc don trong 'data' hoac gui thang. Chap nhan ca hai.
  const don = ((than.data ?? than) ?? {}) as PancakeOrder;

  const maSan = don.marketplace_id === null || don.marketplace_id === undefined
    ? ""
    : String(don.marketplace_id);
  const san = SAN_THEO_MA[maSan];

  // Khong phai don san (Shopify, Facebook, tai quay...) thi khong lam gi:
  // nhung don do da co duong kich hoat rieng bang SDT/email.
  if (!san) {
    return new Response(
      JSON.stringify({ bo_qua: true, ly_do: "khong phai don san da kiem chung", marketplace_id: maSan }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }

  const maDon = String(don.id ?? "").trim();
  if (!maDon) {
    console.error("Don san khong co id", { marketplace_id: maSan, system_id: don.system_id });
    return new Response(JSON.stringify({ error: "Missing order id" }), { status: 400 });
  }

  const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // disabled = true: "da liet ke nhung chua cap gi" — dung co che cong da co,
  // y het don Shopify. CSKH bam Duyet thi moi thanh quyen truy cap.
  //
  // ignoreDuplicates: BAT BUOC. Pancake ban webhook ca khi don duoc CAP NHAT,
  // nen cung mot don se den nhieu lan. Neu dung upsert thuong thi mot don da
  // duoc CSKH duyet se bi dap nguoc ve disabled = true o lan ban tiep theo.
  const { error } = await adminClient
    .from("product_activation_contacts")
    .upsert(
      {
        product_id: DEFAULT_PRODUCT_ID,
        contact_type: "order_code",   // Bao trigger dung doan lai theo hinh dang.
        contact_value: maDon,
        marketplace: san,
        disabled: true,
        note: `Don ${san === "shopee" ? "Shopee" : "TikTok"} cho duyet`,
      },
      { onConflict: "product_id,normalized_value", ignoreDuplicates: true },
    );

  if (error) {
    console.error("Khong xep duoc don san vao hang cho", { san, error: error.message });
    // Tra 500 de Pancake gui lai; mat mot don nghia la mat quyen cua mot khach.
    return new Response(JSON.stringify({ error: "Queue failed" }), { status: 500 });
  }

  return new Response(
    JSON.stringify({ da_xep_hang: true, san, ma_don: maDon }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
});
