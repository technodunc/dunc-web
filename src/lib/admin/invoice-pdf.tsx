import { Document, Font, Page, Path, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import { DUNC_LOGO_PATHS } from "@/components/DuncLogo";
import { type Address, type InvoiceSnapshot, addressLines, money } from "@/lib/admin/sales";

// The tax invoice and the quotation, drawn from the snapshot saved at issue.
// Built-in Helvetica has no rupee sign, so amounts print as plain numbers.

// Never break a word with a hyphen: names and numbers must print whole.
Font.registerHyphenationCallback((word) => [word]);

const INK = "#231f20";
const MUTED = "#6b6667";
const LINE = "#cfcaca";
const s = StyleSheet.create({
  page: { padding: 28, fontSize: 8, fontFamily: "Helvetica", color: INK, lineHeight: 1.35 },
  frame: { borderWidth: 0.8, borderColor: LINE },
  row: { flexDirection: "row" },
  cell: { padding: 6 },
  bold: { fontFamily: "Helvetica-Bold" },
  muted: { color: MUTED },
  title: { fontFamily: "Helvetica-Bold", fontSize: 15, textAlign: "right" },
  band: { backgroundColor: "#f1eeee", borderTopWidth: 0.8, borderBottomWidth: 0.8, borderColor: LINE, paddingVertical: 3, paddingHorizontal: 6, fontFamily: "Helvetica-Bold" },
  th: { fontFamily: "Helvetica-Bold", fontSize: 7, paddingVertical: 4, paddingHorizontal: 3, borderRightWidth: 0.8, borderColor: LINE },
  td: { paddingVertical: 4, paddingHorizontal: 3, borderRightWidth: 0.8, borderColor: LINE },
  right: { textAlign: "right" },
  center: { textAlign: "center" },
});

const day = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso.length === 10 ? `${iso}T12:00:00+05:30` : iso)) : "–";

function Party({ a }: { a: Address }) {
  return (
    <View style={[s.cell, { flex: 1 }]}>
      <Text style={[s.bold, { marginBottom: 2 }]}>{a.name ?? "–"}</Text>
      {addressLines(a).map((l, i) => (
        <Text key={i}>{l}</Text>
      ))}
      {a.state ? <Text>India</Text> : null}
      {a.gstin ? <Text>GSTIN {a.gstin}</Text> : null}
      {a.phone ? <Text style={s.muted}>{a.phone}</Text> : null}
    </View>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <View style={[s.row, { marginBottom: 2 }]}>
      <Text style={[s.muted, { width: 78 }]}>{label}</Text>
      <Text style={s.bold}>: {value}</Text>
    </View>
  );
}

export function InvoiceDocument({ number, kind, issuedAt, cancelled, snap }: { number: string; kind: "tax_invoice" | "quotation"; issuedAt: string; cancelled: boolean; snap: InvoiceSnapshot }) {
  const seller = snap.seller;
  const intra = snap.intra_state;
  const quote = kind === "quotation";
  // Column widths in points; the description takes what is left.
  const taxCols = intra ? [["CGST", "cgst"], ["SGST", "sgst"]] as const : [["IGST", "igst"]] as const;
  const W = { no: 16, hsn: 42, batch: intra ? 44 : 54, exp: 46, qty: 28, rate: 38, mrp: 34, pct: 18, amt: intra ? 42 : 48, total: 52 };
  const totalCans = snap.lines.reduce((n, l) => n + l.cans, 0);
  const state = snap.ship_to.state ?? "";

  return (
    <Document title={`${quote ? "Quotation" : "Tax invoice"} ${number}`} author={seller.legal_name} creator="DUNC admin">
      <Page size="A4" style={s.page}>
        {cancelled && (
          <Text fixed style={{ position: "absolute", top: 360, left: 90, fontSize: 80, color: "#e9d6d6", fontFamily: "Helvetica-Bold", transform: "rotate(-30deg)" }}>
            CANCELLED
          </Text>
        )}
        <View style={s.frame}>
          {/* Seller and title */}
          <View style={s.row}>
            <View style={[s.cell, { width: 96, justifyContent: "center" }]}>
              <Svg viewBox="41 38 320.2 108.4" style={{ width: 84, height: 28 }}>
                {DUNC_LOGO_PATHS.map((d) => (
                  <Path key={d} d={d} fill={INK} />
                ))}
              </Svg>
            </View>
            <View style={[s.cell, { flex: 1 }]}>
              <Text style={[s.bold, { fontSize: 10 }]}>{seller.legal_name}</Text>
              {(seller.address ?? "").split("\n").filter(Boolean).map((l, i) => (
                <Text key={i}>{l}</Text>
              ))}
              <Text>GSTIN {seller.gstin}{seller.fssai ? `   FSSAI ${seller.fssai}` : ""}</Text>
              {seller.phone || seller.email ? <Text>{[seller.phone, seller.email].filter(Boolean).join("   ")}</Text> : null}
            </View>
            <View style={[s.cell, { width: 150, justifyContent: "flex-end" }]}>
              <Text style={s.title}>{quote ? "QUOTATION" : "TAX INVOICE"}</Text>
            </View>
          </View>

          {/* Numbers */}
          <View style={[s.row, { borderTopWidth: 0.8, borderColor: LINE }]}>
            <View style={[s.cell, { flex: 1, borderRightWidth: 0.8, borderColor: LINE }]}>
              <Meta label={quote ? "Quotation no." : "Invoice no."} value={number} />
              <Meta label={quote ? "Quotation date" : "Invoice date"} value={day(issuedAt)} />
              <Meta label="Order" value={snap.order_number} />
            </View>
            <View style={[s.cell, { flex: 1 }]}>
              <Meta label="Place of supply" value={`${state}${intra && seller.state_code ? ` (${seller.state_code})` : ""}`} />
              <Meta label="Supply type" value={intra ? "Within the state (CGST + SGST)" : "Between states (IGST)"} />
            </View>
          </View>

          {/* Parties */}
          <View style={s.row}>
            <Text style={[s.band, { flex: 1, borderRightWidth: 0.8 }]}>Bill To</Text>
            <Text style={[s.band, { flex: 1 }]}>Ship To</Text>
          </View>
          <View style={s.row}>
            <View style={{ flex: 1, borderRightWidth: 0.8, borderColor: LINE }}>
              <Party a={snap.bill_to} />
            </View>
            <Party a={snap.ship_to} />
          </View>

          {/* Lines */}
          <View style={[s.row, { backgroundColor: "#f1eeee", borderTopWidth: 0.8, borderBottomWidth: 0.8, borderColor: LINE }]}>
            <Text style={[s.th, { width: W.no }]}>#</Text>
            <Text style={[s.th, { flex: 1 }]}>Item and description</Text>
            <Text style={[s.th, { width: W.hsn }]}>HSN</Text>
            <Text style={[s.th, { width: W.batch }]}>Batch</Text>
            <Text style={[s.th, { width: W.exp }]}>Best before</Text>
            <Text style={[s.th, s.right, { width: W.qty }]}>Qty</Text>
            <Text style={[s.th, s.right, { width: W.mrp }]}>MRP</Text>
            <Text style={[s.th, s.right, { width: W.rate }]}>Rate</Text>
            {taxCols.map(([label]) => (
              <View key={label} style={[s.th, { width: W.pct + W.amt, paddingHorizontal: 0, paddingVertical: 0 }]}>
                <Text style={[s.center, { paddingVertical: 2, borderBottomWidth: 0.8, borderColor: LINE }]}>{label}</Text>
                <View style={s.row}>
                  <Text style={[s.center, { width: W.pct, paddingVertical: 2, borderRightWidth: 0.8, borderColor: LINE }]}>%</Text>
                  <Text style={[s.right, { width: W.amt, paddingVertical: 2, paddingHorizontal: 3 }]}>Amt</Text>
                </View>
              </View>
            ))}
            <Text style={[s.th, s.right, { width: W.total, borderRightWidth: 0 }]}>Amount</Text>
          </View>
          {snap.lines.map((l, i) => (
            <View key={i} wrap={false} style={[s.row, { borderBottomWidth: 0.8, borderColor: LINE }]}>
              <Text style={[s.td, { width: W.no }]}>{i + 1}</Text>
              <View style={[s.td, { flex: 1 }]}>
                <Text style={s.bold}>{l.description}</Text>
                {l.sku ? <Text style={s.muted}>{l.sku}</Text> : null}
              </View>
              <Text style={[s.td, { width: W.hsn }]}>{l.hsn}</Text>
              <Text style={[s.td, { width: W.batch }]}>{l.batch}</Text>
              <Text style={[s.td, { width: W.exp }]}>{day(l.expiry)}</Text>
              <Text style={[s.td, s.right, { width: W.qty }]}>{l.cans}</Text>
              <Text style={[s.td, s.right, { width: W.mrp }]}>{money(l.mrp)}</Text>
              <Text style={[s.td, s.right, { width: W.rate }]}>{money(l.rate)}</Text>
              {taxCols.map(([label, key]) => (
                <View key={label} style={[s.row, { width: W.pct + W.amt }]}>
                  <Text style={[s.td, s.center, { width: W.pct }]}>{intra ? l.gst_percent / 2 : l.gst_percent}</Text>
                  <Text style={[s.td, s.right, { width: W.amt }]}>{money(l[key])}</Text>
                </View>
              ))}
              <Text style={[s.td, s.right, { width: W.total, borderRightWidth: 0 }]}>{money(l.taxable)}</Text>
            </View>
          ))}

          {/* Totals */}
          <View style={s.row} wrap={false}>
            <View style={[s.cell, { flex: 1, borderRightWidth: 0.8, borderColor: LINE }]}>
              <Text style={s.muted}>Total quantity: {totalCans} cans</Text>
              <Text style={[s.muted, { marginTop: 6 }]}>Total in words</Text>
              <Text style={s.bold}>{snap.total_words}</Text>
              {seller.bank_account_no ? (
                <View style={{ marginTop: 8 }}>
                  <Text style={s.bold}>Bank details</Text>
                  <Text>Account name: {seller.bank_account_name}</Text>
                  <Text>Account number: {seller.bank_account_no}</Text>
                  <Text>IFSC: {seller.bank_ifsc}{seller.bank_name ? `   Bank: ${seller.bank_name}` : ""}</Text>
                  {seller.bank_branch ? <Text>Branch: {seller.bank_branch}</Text> : null}
                </View>
              ) : null}
            </View>
            <View style={[s.cell, { width: 200 }]}>
              {(
                [
                  ["Sub total", snap.taxable],
                  ...(intra ? [["CGST", snap.cgst], ["SGST", snap.sgst]] : [["IGST", snap.igst]]),
                  ...(snap.delivery > 0 ? [["Delivery", snap.delivery]] : []),
                ] as [string, number][]
              ).map(([label, value]) => (
                <View key={label} style={[s.row, { justifyContent: "space-between", marginBottom: 3 }]}>
                  <Text>{label}</Text>
                  <Text>{money(value)}</Text>
                </View>
              ))}
              <View style={[s.row, { justifyContent: "space-between", borderTopWidth: 0.8, borderColor: LINE, paddingTop: 4, marginTop: 2 }]}>
                <Text style={[s.bold, { fontSize: 10 }]}>Total (INR)</Text>
                <Text style={[s.bold, { fontSize: 10 }]}>{money(snap.total)}</Text>
              </View>
            </View>
          </View>

          {/* Terms and signature */}
          <View style={[s.row, { borderTopWidth: 0.8, borderColor: LINE }]} wrap={false}>
            <View style={[s.cell, { flex: 1, borderRightWidth: 0.8, borderColor: LINE }]}>
              {snap.terms ? (
                <>
                  <Text style={s.bold}>Terms and conditions</Text>
                  {snap.terms.split("\n").filter(Boolean).map((t, i) => (
                    <Text key={i}>{t}</Text>
                  ))}
                </>
              ) : null}
              {quote ? <Text style={[s.muted, { marginTop: 4 }]}>This is a quotation, not a tax invoice. Batch and best-before date are fixed when the order is confirmed.</Text> : null}
            </View>
            <View style={[s.cell, { width: 200, justifyContent: "space-between", minHeight: 62 }]}>
              <Text style={s.right}>For {seller.legal_name}</Text>
              <Text style={[s.right, s.muted]}>Authorised signatory</Text>
            </View>
          </View>
        </View>
        <Text fixed style={[s.muted, { position: "absolute", bottom: 14, left: 28, right: 28, textAlign: "center", fontSize: 7 }]} render={({ pageNumber, totalPages }) => `${number}   Page ${pageNumber} of ${totalPages}`} />
      </Page>
    </Document>
  );
}
