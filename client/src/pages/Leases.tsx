import { useState,useEffect,useRef } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { useLocation, Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import DashboardLayout from "@/components/DashboardLayout";
import {
  FileText, Plus, CheckCircle2, Clock, Send, AlertTriangle,
  Home, DollarSign, Calendar, Key, ChevronRight, Users, Pencil, Trash2, Upload
} from "lucide-react";
import { approvedStatesShort, approvedStatesPhrase } from "@shared/leaseStateApprovals";

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-gray-100 text-gray-700",
  sent: "bg-blue-100 text-blue-800",
  tenant_signed: "bg-amber-100 text-amber-800",
  awaiting_payment: "bg-amber-100 text-amber-800",
  paid: "bg-cyan-100 text-cyan-800",
  signed: "bg-green-100 text-green-800",
  active: "bg-emerald-100 text-emerald-800",
  expired: "bg-orange-100 text-orange-800",
  terminated: "bg-red-100 text-red-800",
};

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  sent: "Sent to tenant",
  tenant_signed: "Tenant signed",
  awaiting_payment: "Awaiting payment",
  paid: "Paid — review key pickup",
  signed: "Fully executed",
  active: "Active",
  expired: "Expired",
  terminated: "Terminated",
};

const US_STATES = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD",
  "MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC",
  "SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","DC"
];

function formatCents(cents: number) {
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 0 })}`;
}

function formatDate(d: string | Date | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

const emptyForm: {
  tenantName: string; tenantEmail: string; tenantPhone: string;
  state: string; propertyAddress: string;
  monthlyRentDollars: string; securityDepositDollars: string;
  leaseStartDate: string; leaseEndDate: string;
  leaseTerm: "month_to_month" | "6_months" | "12_months" | "24_months" | "36_months";
  accessMethod: "lockbox" | "key_pickup" | "in_person" | "other";
  lockboxCode: string; accessInstructions: string; notes: string;
  firstMonthPaidOffPlatform: boolean; depositPaidOffPlatform: boolean;
  offPlatformPaymentMethod: string;
} = {
  tenantName: "", tenantEmail: "", tenantPhone: "",
  state: "", propertyAddress: "",
  monthlyRentDollars: "", securityDepositDollars: "",
  leaseStartDate: "", leaseEndDate: "",
  leaseTerm: "12_months",
  accessMethod: "key_pickup",
  lockboxCode: "", accessInstructions: "", notes: "",
  firstMonthPaidOffPlatform: false, depositPaidOffPlatform: false,
  offPlatformPaymentMethod: "Zelle",
};

function LeaseEditForm({ lease, onClose }: { lease: any; onClose: () => void }) {
  const [form, setForm] = useState({
    leaseStartDate: lease.leaseStartDate ?? "",
    leaseEndDate: lease.leaseEndDate ?? "",
    monthlyRent: lease.monthlyRent ? (lease.monthlyRent / 100).toString() : "",
    securityDeposit: lease.securityDeposit ? (lease.securityDeposit / 100).toString() : "",
    leaseTerm: lease.leaseTerm ?? "24_months",
    // template variable fields (not in lease_agreements row — start blank)
    landlordName: "",
    landlordCompany: "",
    landlordAddress: "",
    occupants: "",
    rentDueDay: "",
    lateFee: "",
    utilities: "",
    petsAllowed: "",
    parking: "",
    paymentMethods: "",
  });

  const fillFieldsMut = (trpc as any).leaseDocs.fillFields.useMutation({
    onError: (e: any) => toast.error(e.message ?? "Failed to save lease fields"),
  });

  const updateMutation = trpc.leases.updateDraft.useMutation({
    onSuccess: (data: any) => {
      // After core fields saved, save any template variable fields that were entered.
      const extraVars: Record<string, string> = {};
      if (form.landlordName.trim()) extraVars.landlord_name = form.landlordName.trim();
      if (form.landlordCompany.trim()) extraVars.landlord_company = form.landlordCompany.trim();
      if (form.landlordAddress.trim()) extraVars.landlord_address = form.landlordAddress.trim();
      if (form.occupants.trim()) extraVars.occupants = form.occupants.trim();
      if (form.rentDueDay.trim()) extraVars.rent_due_day = form.rentDueDay.trim();
      if (form.lateFee.trim()) extraVars.late_fee = form.lateFee.trim();
      if (form.utilities.trim()) extraVars.utilities = form.utilities.trim();
      if (form.petsAllowed.trim()) extraVars.pets_allowed = form.petsAllowed.trim();
      if (form.parking.trim()) extraVars.parking = form.parking.trim();
      if (form.paymentMethods.trim()) extraVars.payment_methods = form.paymentMethods.trim();

      const docId = data?.leaseDocumentId ?? lease.leaseDocumentId;
      if (Object.keys(extraVars).length > 0 && docId) {
        fillFieldsMut.mutate({ id: docId, variables: extraVars }, {
          onSuccess: () => { toast.success("Lease updated"); onClose(); },
        });
      } else {
        toast.success("Lease updated");
        onClose();
      }
    },
    onError: (e: any) => toast.error(e.message),
  });

  const isSaving = updateMutation.isPending || fillFieldsMut.isPending;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Start Date</Label>
          <Input type="date" value={form.leaseStartDate} onChange={e => setForm(f => ({ ...f, leaseStartDate: e.target.value }))} />
        </div>
        <div>
          <Label>End Date</Label>
          <Input type="date" value={form.leaseEndDate} onChange={e => setForm(f => ({ ...f, leaseEndDate: e.target.value }))} />
        </div>
        <div>
          <Label>Monthly Rent ($)</Label>
          <Input type="number" value={form.monthlyRent} onChange={e => setForm(f => ({ ...f, monthlyRent: e.target.value }))} />
        </div>
        <div>
          <Label>Security Deposit ($)</Label>
          <Input type="number" value={form.securityDeposit} onChange={e => setForm(f => ({ ...f, securityDeposit: e.target.value }))} />
        </div>
      </div>
      <div>
        <Label>Lease Term</Label>
        <Select value={form.leaseTerm} onValueChange={v => setForm(f => ({ ...f, leaseTerm: v }))}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="12_months">12 Months</SelectItem>
            <SelectItem value="24_months">24 Months</SelectItem>
            <SelectItem value="36_months">36 Months</SelectItem>
            <SelectItem value="month_to_month">Month-to-Month</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="border-t pt-3">
        <p className="text-xs font-semibold text-gray-500 uppercase mb-3">Lease Document Fields</p>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Landlord Name on Lease</Label>
              <Input placeholder="e.g. Jane Smith" value={form.landlordName} onChange={e => setForm(f => ({ ...f, landlordName: e.target.value }))} />
            </div>
            <div>
              <Label>Company / DBA</Label>
              <Input placeholder="e.g. Redrock Property Group LLC" value={form.landlordCompany} onChange={e => setForm(f => ({ ...f, landlordCompany: e.target.value }))} />
            </div>
          </div>
          <div>
            <Label>Landlord / Company Address</Label>
            <Input placeholder="e.g. 123 Main St, Memphis, TN 38115" value={form.landlordAddress} onChange={e => setForm(f => ({ ...f, landlordAddress: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Rent Due Day</Label>
              <Input placeholder="e.g. 1st" value={form.rentDueDay} onChange={e => setForm(f => ({ ...f, rentDueDay: e.target.value }))} />
            </div>
            <div>
              <Label>Late Fee</Label>
              <Input placeholder="e.g. $150.00" value={form.lateFee} onChange={e => setForm(f => ({ ...f, lateFee: e.target.value }))} />
            </div>
          </div>
          <div>
            <Label>Authorized Occupants</Label>
            <Input placeholder="e.g. 2 adults" value={form.occupants} onChange={e => setForm(f => ({ ...f, occupants: e.target.value }))} />
          </div>
          <div>
            <Label>Utilities</Label>
            <Input placeholder="e.g. Tenant pays all utilities" value={form.utilities} onChange={e => setForm(f => ({ ...f, utilities: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Pets Allowed</Label>
              <Input placeholder="e.g. No pets allowed" value={form.petsAllowed} onChange={e => setForm(f => ({ ...f, petsAllowed: e.target.value }))} />
            </div>
            <div>
              <Label>Parking</Label>
              <Input placeholder="e.g. 1 assigned space" value={form.parking} onChange={e => setForm(f => ({ ...f, parking: e.target.value }))} />
            </div>
          </div>
          <div>
            <Label>Accepted Payment Methods</Label>
            <Input placeholder="e.g. Keycove tenant portal, ACH / direct deposit, Check, Money order" value={form.paymentMethods} onChange={e => setForm(f => ({ ...f, paymentMethods: e.target.value }))} />
          </div>
        </div>
      </div>

      <Button
        className="w-full bg-[#1B2B5E] hover:bg-[#2D3F7C] text-white"
        onClick={() => updateMutation.mutate({
          leaseId: lease.id,
          leaseStartDate: form.leaseStartDate || undefined,
          leaseEndDate: form.leaseEndDate || undefined,
          monthlyRent: form.monthlyRent ? Math.round(parseFloat(form.monthlyRent) * 100) : undefined,
          securityDeposit: form.securityDeposit ? Math.round(parseFloat(form.securityDeposit) * 100) : undefined,
          leaseTerm: form.leaseTerm as any,
        })}
        disabled={isSaving}
      >
        {isSaving ? "Saving..." : "Save & Re-render Lease"}
      </Button>
    </div>
  );
}

// Field editor for non-draft (sent/signed/active) leases. Uses leases.update,
// which edits the stored fields WITHOUT re-rendering or re-issuing the signed
// document — safe to run on an executed lease. For drafts use LeaseEditForm.
function LeaseFieldEditForm({ lease, onClose, onSaved }: { lease: any; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    tenantName: lease.tenantName ?? "",
    tenantEmail: lease.tenantEmail ?? "",
    tenantPhone: lease.tenantPhone ?? "",
    monthlyRent: lease.monthlyRent ? (lease.monthlyRent / 100).toString() : "",
    securityDeposit: lease.securityDeposit ? (lease.securityDeposit / 100).toString() : "",
    leaseStartDate: lease.leaseStartDate ?? "",
    leaseEndDate: lease.leaseEndDate ?? "",
  });

  const updateMutation = trpc.leases.update.useMutation({
    onSuccess: () => { toast.success("Lease updated"); onSaved(); onClose(); },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <div className="rounded-md bg-blue-50 border border-blue-200 p-3 text-xs text-blue-900">
        Updates the lease record only — it does not re-render or re-issue the
        signed document. Changing the tenant email updates where future links go.
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Tenant Name</Label>
          <Input value={form.tenantName} onChange={e => setForm(f => ({ ...f, tenantName: e.target.value }))} />
        </div>
        <div>
          <Label>Tenant Email</Label>
          <Input type="email" autoComplete="off" value={form.tenantEmail} onChange={e => setForm(f => ({ ...f, tenantEmail: e.target.value }))} />
        </div>
        <div>
          <Label>Tenant Phone</Label>
          <Input value={form.tenantPhone} onChange={e => setForm(f => ({ ...f, tenantPhone: e.target.value }))} />
        </div>
        <div>
          <Label>Monthly Rent ($)</Label>
          <Input type="number" value={form.monthlyRent} onChange={e => setForm(f => ({ ...f, monthlyRent: e.target.value }))} />
        </div>
        <div>
          <Label>Security Deposit ($)</Label>
          <Input type="number" value={form.securityDeposit} onChange={e => setForm(f => ({ ...f, securityDeposit: e.target.value }))} />
        </div>
        <div>
          <Label>Start Date</Label>
          <Input type="date" value={form.leaseStartDate} onChange={e => setForm(f => ({ ...f, leaseStartDate: e.target.value }))} />
        </div>
        <div>
          <Label>End Date</Label>
          <Input type="date" value={form.leaseEndDate} onChange={e => setForm(f => ({ ...f, leaseEndDate: e.target.value }))} />
        </div>
      </div>
      <div className="flex gap-2 pt-1">
        <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
        <Button
          className="flex-1 bg-[#1B2B5E] hover:bg-[#2D3F7C] text-white"
          disabled={updateMutation.isPending}
          onClick={() => updateMutation.mutate({
            leaseId: lease.id,
            tenantName: form.tenantName.trim() || undefined,
            tenantEmail: form.tenantEmail.trim() || undefined,
            tenantPhone: form.tenantPhone.trim() || undefined,
            monthlyRent: form.monthlyRent ? Math.round(parseFloat(form.monthlyRent) * 100) : undefined,
            securityDeposit: form.securityDeposit ? Math.round(parseFloat(form.securityDeposit) * 100) : undefined,
            leaseStartDate: form.leaseStartDate || undefined,
            leaseEndDate: form.leaseEndDate || undefined,
          })}
        >
          {updateMutation.isPending ? "Saving..." : "Save Changes"}
        </Button>
      </div>
    </div>
  );
}

/**
 * OfflinePaymentDialog — lets a landlord mark arrears months as paid when the
 * tenant paid off-platform (cash, Zelle, check, etc.). Reuses the existing
 * `leases.recordRentPayment` mutation (one call per selected month), which also
 * mirrors the payment into the accounting ledger. Clearing a month removes it
 * from the arrears banner.
 */
function OfflinePaymentDialog({ row, onClose }: { row: any; onClose: () => void }) {
  const utils = trpc.useUtils();
  const periods: string[] = row?.unpaidPeriods ?? [];
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [method, setMethod] = useState("Cash");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  // Reset selections whenever a new row is opened (default: all months checked).
  const rowKey = row ? `${row.leaseId}:${periods.join(",")}` : "";
  const [lastKey, setLastKey] = useState("");
  if (row && rowKey !== lastKey) {
    setLastKey(rowKey);
    setSelected(new Set(periods));
    setMethod("Cash");
    setNote("");
  }

  const fmt = (p: string) => {
    const d = new Date(`${p}T12:00:00Z`);
    return d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  };

  const recordMutation = (trpc as any).leases.recordRentPayment.useMutation();

  const toggle = (p: string) =>
    setSelected((s) => { const n = new Set(s); n.has(p) ? n.delete(p) : n.add(p); return n; });

  const submit = async () => {
    if (!row || selected.size === 0) return;
    setSaving(true);
    try {
      for (const period of periods.filter((p) => selected.has(p))) {
        await recordMutation.mutateAsync({
          leaseId: row.leaseId,
          periodMonth: period,
          amountCents: row.monthlyRent,
          method: method.trim() || "Offline",
          note: note.trim() || undefined,
        });
      }
      toast.success(`Recorded ${selected.size} month${selected.size === 1 ? "" : "s"} as paid (${method.trim() || "Offline"})`);
      await (utils as any).leases.arrearsByLandlord.invalidate();
      onClose();
    } catch (e: any) {
      toast.error(e?.message ?? "Could not record payment");
    } finally {
      setSaving(false);
    }
  };

  const selectedCents = periods.filter((p) => selected.has(p)).length * (row?.monthlyRent ?? 0);

  return (
    <Dialog open={!!row} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record offline payment{row ? ` — ${row.tenantName}` : ""}</DialogTitle>
        </DialogHeader>
        {row && (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              Mark the months {row.tenantName} paid you directly (cash, Zelle, check, etc.).
              This clears them from arrears and logs the income to Accounting.
            </p>
            <div>
              <Label className="text-xs uppercase tracking-wide text-gray-500">Months to mark paid</Label>
              <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto rounded-md border border-gray-200 p-3">
                {periods.map((p) => (
                  <label key={p} className="flex items-center justify-between gap-3 text-sm cursor-pointer">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selected.has(p)}
                        onChange={() => toggle(p)}
                        className="w-4 h-4 accent-[#1B2B5E]"
                      />
                      {fmt(p)}
                    </span>
                    <span className="font-mono text-gray-500">${(row.monthlyRent / 100).toLocaleString("en-US")}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Payment method</Label>
                <Select value={method} onValueChange={setMethod}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["Cash", "Zelle", "Venmo", "Cash App", "Check", "Bank transfer", "Money order", "Other"].map((m) => (
                      <SelectItem key={m} value={m}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Note (optional)</Label>
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. check #1042" />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-sm text-gray-600">
                {selected.size} month{selected.size === 1 ? "" : "s"} · <strong>${(selectedCents / 100).toLocaleString("en-US")}</strong>
              </span>
              <div className="flex gap-2">
                <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
                <Button
                  className="bg-[#1B2B5E] hover:bg-[#2D3F7C] text-white"
                  disabled={saving || selected.size === 0}
                  onClick={submit}
                >
                  {saving ? "Recording..." : "Mark as paid"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function Leases() {
  const { user, isAuthenticated } = useAuth();
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedLease, setSelectedLease] = useState<any>(null);
  const [editLease, setEditLease] = useState<any>(null);
  const [editFieldsLease, setEditFieldsLease] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState<"draft" | "active" | null>(null);
  const [form, setForm] = useState(emptyForm);

  const { data: leases, refetch } = trpc.leases.list.useQuery(undefined, {
    enabled: isAuthenticated,
    retry: false,
  });
  const focus=useRef(Number(new URLSearchParams(window.location.search).get("focus")));
  useEffect(()=>{
    if(!focus.current||!leases)return;
    const target=leases.find(row=>row.id===focus.current);
    if(target)setSelectedLease(target);
    focus.current=0;
  },[leases]);


  // Arrears summary — drives the red banner at the top of the page.
  const { data: arrears } = (trpc as any).leases.arrearsByLandlord.useQuery(undefined, {
    enabled: isAuthenticated,
    retry: false,
  });
  // Arrears row the landlord is recording an offline (cash/Zelle/check) payment for.
  const [offlinePayRow, setOfflinePayRow] = useState<any>(null);

  const createMutation = trpc.leases.create.useMutation({
    onSuccess: () => {
      toast.success("Lease created as draft");
      setCreateOpen(false);
      setForm(emptyForm);
      refetch();
    },
    onError: (e) => toast.error(e.message),
  });

  const sendMutation = trpc.leases.send.useMutation({
    onSuccess: () => {
      toast.success("Lease sent to tenant");
      refetch();
    },
    onError: (e) => toast.error(e.message),
  });

  const updateMutation = trpc.leases.update.useMutation({
    onSuccess: () => {
      toast.success("Lease updated");
      refetch();
    },
    onError: (e) => toast.error(e.message),
  });

  const [pickup,setPickup]=useState("");
  const [useBox,setUseBox]=useState(false);
  const [boxCode,setBoxCode]=useState("");
  useEffect(()=>{
    setPickup(selectedLease?.accessInstructions??"");
    setUseBox(selectedLease?.accessMethod==="lockbox");
    setBoxCode(selectedLease?.accessMethod==="lockbox"?(selectedLease.lockboxCode??""):"");
  },[selectedLease?.id]);
  const release=trpc.leases.releaseKeys.useMutation({
    onSuccess:()=>{toast.success("Access instructions posted and email accepted");setPickup("");setSelectedLease(null);refetch()},
    onError:e=>toast.error(e.message)
  });
  const landlordSignMutation = trpc.leases.landlordSign.useMutation({
    onSuccess: (data) => {
      if(data.branch==="resend_required")toast.error("Countersigned. Payment email failed. Use Resend.");
      else toast.success(data.branch==="review_pickup"?"Countersigned. Approve key pickup separately.":"Countersigned. Payment email accepted.");
      refetch();
    },
    onError: (e) => toast.error(e.message),
  });

  // Resend the signing/payment reminder email. Server only allows this when
  // the tenant action is still pending (sent / tenant_signed / awaiting_payment).
  const resendMutation = (trpc as any).leases.resend.useMutation({
    onSuccess: () => {
      toast.success("Reminder email re-sent to the tenant");
      refetch();
    },
    onError: (e: any) => toast.error(e.message),
  });

  // Countersign dialog state — captures the landlord's typed legal name as a
  // legally binding electronic signature before flipping status to "signed".
  const [countersignFor, setCountersignFor] = useState<any | null>(null);
  const [countersignName, setCountersignName] = useState("");

  // Edit-tenant-info dialog state — landlords can retarget the tenant email
  // or fix a typo at any stage of the lease lifecycle.
  const [editTenantFor, setEditTenantFor] = useState<any | null>(null);
  const [editTenantName, setEditTenantName] = useState("");
  const [editTenantEmail, setEditTenantEmail] = useState("");

  // Reset-to-draft dialog state — destructive escape hatch when a lease ended
  // up "signed" without an actual signature, or needs to be re-sent to a
  // different person.
  const [resetFor, setResetFor] = useState<any | null>(null);
  const [resetReason, setResetReason] = useState("");

  const resetMutation = (trpc as any).leases.resetToDraft.useMutation({
    onSuccess: () => {
      toast.success("Lease reset to draft — re-send when ready");
      refetch();
      setResetFor(null);
      setSelectedLease(null);
    },
    onError: (e: any) => toast.error(e.message),
  });

  // Hard delete — wipes the lease + dependent rows. Pro members only.
  const [deleteFor, setDeleteFor] = useState<any | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const deleteMutation = (trpc as any).leases.delete.useMutation({
    onSuccess: () => {
      toast.success("Lease permanently deleted");
      refetch();
      setDeleteFor(null);
      setDeleteConfirmText("");
      setSelectedLease(null);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const editTenantMutation = trpc.leases.update.useMutation({
    onSuccess: () => {
      toast.success("Tenant info updated");
      refetch();
      setEditTenantFor(null);
    },
    onError: (e) => toast.error(e.message),
  });

  // Off-platform payment fallback. Keycove-rails (Stripe) is the default —
  // this is here only so a landlord who took Zelle/Venmo/check/cash can keep
  // the lease moving without manual DB surgery.
  const confirmPaymentMutation = (trpc as any).leases.confirmPaymentReceived.useMutation({
    onSuccess: (data: any) => {
      setSelectedLease(null);
      if (data.status === "paid") {
        toast.success("Payment confirmed — review key pickup");
      } else {
        toast.success("Payment recorded");
      }
      refetch();
    },
    onError: (e: any) => toast.error(e.message),
  });
  const [payMethod, setPayMethod] = useState<string>("Keycove");

  const duplicateMutation = (trpc as any).leases.duplicate.useMutation({
    onSuccess: (data: any) => {
      toast.success("Lease duplicated — fill in the new tenant + dates");
      refetch();
      setSelectedLease(null);
      if (data?.id) navigate(`/leases?edit=${data.id}`);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const generateDocMutation = trpc.leases.updateDraft.useMutation({
    onSuccess: (data, variables) => {
      refetch();
      if (data.leaseDocumentId) {
        setSelectedLease(null);
        navigate(`/leases/draft/${data.leaseDocumentId}`);
      } else {
        toast.error("No state template available — draft manually via the wizard");
      }
    },
    onError: (e) => toast.error(e.message),
  });

  if (!isAuthenticated) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <FileText className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-gray-700 mb-2">Sign in required</h2>
            <Button onClick={() => navigate("/")}>Go Home</Button>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const draft = leases?.filter(l => l.status === "draft").length ?? 0;
  const active = leases?.filter(l => l.status === "signed" || l.status === "active").length ?? 0;
  const total = leases?.length ?? 0;

  const displayed = !leases ? [] : statusFilter === "draft"
    ? leases.filter(l => l.status === "draft")
    : statusFilter === "active"
    ? leases.filter(l => l.status === "signed" || l.status === "active")
    : leases;

  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
              <FileText className="w-8 h-8 text-[#1B2B5E]" />
              Lease Agreements
            </h1>
            <p className="text-gray-500 mt-1">Built-in {approvedStatesShort()} leases or upload your own — create, send, and track e-signatures</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" asChild><a href="/agreements">Contracts &amp; leases</a></Button>
            <Link href="/move-to-keycove">
              <Button variant="outline" className="gap-2">
                <Upload className="w-4 h-4" /> Import Tenants
              </Button>
            </Link>
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button className="bg-[#1B2B5E] hover:bg-[#2D3F7C] text-white gap-2">
                <Plus className="w-4 h-4" /> New Lease
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[#1B2B5E]" />
                  Create Lease Agreement
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 mt-2">
                <p className="text-sm bg-blue-50 border border-blue-200 rounded-lg p-3 text-blue-800">
                  <strong>How signing works:</strong> Send the lease → <strong>tenant signs first</strong> →
                  <strong> you countersign</strong> → tenant gets a payment link for deposit + first month
                  (unless you already collected off-platform — see below) → lease goes <strong>Active</strong> and
                  move-in instructions are emailed automatically.
                </p>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label>Tenant Name *</Label>
                    <Input value={form.tenantName} onChange={e => setForm(f => ({ ...f, tenantName: e.target.value }))} placeholder="Jane Smith" />
                  </div>
                  <div>
                    <Label>Tenant Email *</Label>
                    <Input type="email" value={form.tenantEmail} onChange={e => setForm(f => ({ ...f, tenantEmail: e.target.value }))} placeholder="tenant@email.com" />
                  </div>
                  <div>
                    <Label>Tenant Phone</Label>
                    <Input value={form.tenantPhone} onChange={e => setForm(f => ({ ...f, tenantPhone: e.target.value }))} placeholder="(704) 555-0100" />
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-3">
                  <div className="col-span-3">
                    <Label>Property Address *</Label>
                    <Input value={form.propertyAddress} onChange={e => setForm(f => ({ ...f, propertyAddress: e.target.value }))} placeholder="123 Main St, Charlotte" />
                  </div>
                  <div>
                    <Label>State *</Label>
                    <Select value={form.state} onValueChange={v => setForm(f => ({ ...f, state: v }))}>
                      <SelectTrigger><SelectValue placeholder="NC" /></SelectTrigger>
                      <SelectContent className="max-h-48">
                        {US_STATES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Monthly Rent (dollars) *</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                      <Input className="pl-7" type="number" min="0" value={form.monthlyRentDollars} onChange={e => setForm(f => ({ ...f, monthlyRentDollars: e.target.value }))} placeholder="1500" />
                    </div>
                  </div>
                  <div>
                    <Label>Security Deposit (dollars)</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                      <Input className="pl-7" type="number" min="0" value={form.securityDepositDollars} onChange={e => setForm(f => ({ ...f, securityDepositDollars: e.target.value }))} placeholder="1500" />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label>Lease Start *</Label>
                    <Input type="date" value={form.leaseStartDate} onChange={e => setForm(f => ({ ...f, leaseStartDate: e.target.value }))} />
                  </div>
                  <div>
                    <Label>Lease End</Label>
                    <Input type="date" value={form.leaseEndDate} onChange={e => setForm(f => ({ ...f, leaseEndDate: e.target.value }))} />
                  </div>
                  <div>
                    <Label>Lease Term</Label>
                    <Select value={form.leaseTerm} onValueChange={v => setForm(f => ({ ...f, leaseTerm: v as any }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="12_months">12 Months</SelectItem>
                        <SelectItem value="24_months">24 Months</SelectItem>
                        <SelectItem value="36_months">36 Months</SelectItem>
                        <SelectItem value="6_months">6 Months</SelectItem>
                        <SelectItem value="month_to_month">Month-to-Month</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="border-t pt-4">
                  <h3 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
                    <Key className="w-4 h-4" /> Access / Move-in Instructions
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Access Method</Label>
                      <Select value={form.accessMethod} onValueChange={v => setForm(f => ({ ...f, accessMethod: v as any }))}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="lockbox">Lockbox</SelectItem>
                          <SelectItem value="key_pickup">Key Pickup</SelectItem>
                          <SelectItem value="in_person">In Person</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {form.accessMethod === "lockbox" && (
                      <div>
                        <Label>Lockbox Code</Label>
                        <Input value={form.lockboxCode} onChange={e => setForm(f => ({ ...f, lockboxCode: e.target.value }))} placeholder="1234" />
                      </div>
                    )}
                  </div>
                  <div className="mt-3">
                    <Label>Access Instructions</Label>
                    <Textarea
                      value={form.accessInstructions}
                      onChange={e => setForm(f => ({ ...f, accessInstructions: e.target.value }))}
                      placeholder={form.accessMethod === "lockbox" ? "Lockbox is on the front door handle" : "Keys available at 123 Office Dr, Suite 4"}
                      rows={2}
                    />
                  </div>
                </div>

                <div>
                  <Label>Notes (internal)</Label>
                  <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Pet deposit, parking, utilities included..." rows={2} />
                </div>

                {/* Off-platform-paid escape hatch — collect Zelle/check/cash
                    upfront, skip the Stripe payment email after countersign,
                    go straight to ACTIVE + move-in instructions. */}
                <div className="border border-emerald-200 bg-emerald-50/60 rounded-lg p-4 space-y-3">
                  <div>
                    <h3 className="font-semibold text-emerald-900 flex items-center gap-2 text-sm">
                      <DollarSign className="w-4 h-4" /> Already collected deposit / first month off-platform?
                    </h3>
                    <p className="text-xs text-emerald-800/80 mt-1">
                      Check the boxes below if you already took these payments via Zelle, Venmo, check, or cash.
                      Keycove will skip the Stripe payment link after you countersign and email the tenant their
                      move-in instructions immediately. Amounts auto-post to Accounting.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex items-start gap-2 cursor-pointer p-2 rounded-md bg-white/70 border border-emerald-100 hover:border-emerald-300 transition-colors">
                      <input
                        type="checkbox"
                        className="mt-0.5 w-4 h-4 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500"
                        checked={form.firstMonthPaidOffPlatform}
                        onChange={e => setForm(f => ({ ...f, firstMonthPaidOffPlatform: e.target.checked }))}
                      />
                      <div className="text-xs">
                        <div className="font-semibold text-emerald-900">First month's rent collected</div>
                        <div className="text-emerald-800/70">{form.monthlyRentDollars ? `$${form.monthlyRentDollars}` : "(set rent above)"}</div>
                      </div>
                    </label>
                    <label className={`flex items-start gap-2 p-2 rounded-md bg-white/70 border transition-colors ${form.securityDepositDollars && parseFloat(form.securityDepositDollars) > 0 ? "border-emerald-100 hover:border-emerald-300 cursor-pointer" : "border-gray-200 opacity-50 cursor-not-allowed"}`}>
                      <input
                        type="checkbox"
                        className="mt-0.5 w-4 h-4 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500"
                        disabled={!form.securityDepositDollars || parseFloat(form.securityDepositDollars) === 0}
                        checked={form.depositPaidOffPlatform}
                        onChange={e => setForm(f => ({ ...f, depositPaidOffPlatform: e.target.checked }))}
                      />
                      <div className="text-xs">
                        <div className="font-semibold text-emerald-900">Security deposit collected</div>
                        <div className="text-emerald-800/70">{form.securityDepositDollars ? `$${form.securityDepositDollars}` : "(no deposit set)"}</div>
                      </div>
                    </label>
                  </div>
                  {(form.firstMonthPaidOffPlatform || form.depositPaidOffPlatform) && (
                    <div>
                      <Label className="text-xs text-emerald-900">How did you collect it?</Label>
                      <Select
                        value={form.offPlatformPaymentMethod}
                        onValueChange={v => setForm(f => ({ ...f, offPlatformPaymentMethod: v }))}
                      >
                        <SelectTrigger className="bg-white"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Zelle">Zelle</SelectItem>
                          <SelectItem value="Venmo">Venmo</SelectItem>
                          <SelectItem value="Cash App">Cash App</SelectItem>
                          <SelectItem value="Check">Check</SelectItem>
                          <SelectItem value="Cash">Cash</SelectItem>
                          <SelectItem value="ACH (external bank)">ACH (external bank)</SelectItem>
                          <SelectItem value="Wire">Wire</SelectItem>
                          <SelectItem value="Other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-[11px] text-emerald-800/70 mt-1">
                        Logged in the lease's internal notes + posted to Accounting as income.
                      </p>
                    </div>
                  )}
                </div>

                <Button
                  className="w-full bg-[#1B2B5E] hover:bg-[#2D3F7C] text-white"
                  onClick={() => {
                    if (!form.tenantName || !form.tenantEmail || !form.state || !form.propertyAddress || !form.monthlyRentDollars || !form.leaseStartDate) {
                      return toast.error("Please fill in all required fields");
                    }
                    createMutation.mutate({
                      tenantName: form.tenantName,
                      tenantEmail: form.tenantEmail,
                      tenantPhone: form.tenantPhone || undefined,
                      state: form.state,
                      propertyAddress: form.propertyAddress,
                      monthlyRent: Math.round(parseFloat(form.monthlyRentDollars) * 100),
                      securityDeposit: form.securityDepositDollars ? Math.round(parseFloat(form.securityDepositDollars) * 100) : 0,
                      leaseStartDate: form.leaseStartDate,
                      leaseEndDate: form.leaseEndDate || undefined,
                      leaseTerm: form.leaseTerm,
                      accessMethod: form.accessMethod,
                      lockboxCode: form.lockboxCode || undefined,
                      accessInstructions: form.accessInstructions || undefined,
                      notes: form.notes || undefined,
                      firstMonthPaid: form.firstMonthPaidOffPlatform || undefined,
                      depositPaid: form.depositPaidOffPlatform || undefined,
                      offPlatformPaymentMethod: (form.firstMonthPaidOffPlatform || form.depositPaidOffPlatform)
                        ? form.offPlatformPaymentMethod
                        : undefined,
                    } as any);
                  }}
                  disabled={createMutation.isPending}
                >
                  {createMutation.isPending ? "Creating..." : "Create Lease (Draft)"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
          </div>
        </div>

        {/* Stats / Filter Tabs */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          <Card
            className={`cursor-pointer transition-all hover:shadow-md ${statusFilter === null ? "border-[#1B2B5E] bg-[#1B2B5E]/5 ring-2 ring-[#1B2B5E]" : "border-gray-200"}`}
            onClick={() => setStatusFilter(null)}
          >
            <CardContent className="pt-4 pb-4 flex items-center gap-3">
              <FileText className="w-8 h-8 text-gray-500" />
              <div>
                <div className="text-2xl font-bold text-gray-800">{total}</div>
                <div className="text-sm text-gray-500">All Leases</div>
              </div>
            </CardContent>
          </Card>
          <Card
            className={`cursor-pointer transition-all hover:shadow-md ${statusFilter === "draft" ? "border-blue-500 bg-blue-100 ring-2 ring-blue-500" : "border-blue-200 bg-blue-50"}`}
            onClick={() => setStatusFilter(f => f === "draft" ? null : "draft")}
          >
            <CardContent className="pt-4 pb-4 flex items-center gap-3">
              <Clock className="w-8 h-8 text-blue-600" />
              <div>
                <div className="text-2xl font-bold text-blue-800">{draft}</div>
                <div className="text-sm text-blue-700">Drafts</div>
              </div>
            </CardContent>
          </Card>
          <Card
            className={`cursor-pointer transition-all hover:shadow-md ${statusFilter === "active" ? "border-green-500 bg-green-100 ring-2 ring-green-500" : "border-green-200 bg-green-50"}`}
            onClick={() => setStatusFilter(f => f === "active" ? null : "active")}
          >
            <CardContent className="pt-4 pb-4 flex items-center gap-3">
              <CheckCircle2 className="w-8 h-8 text-green-600" />
              <div>
                <div className="text-2xl font-bold text-green-800">{active}</div>
                <div className="text-sm text-green-700">Signed / Active</div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Arrears alert — only renders when there are tenants behind. */}
        {Array.isArray(arrears) && arrears.length > 0 && (
          <Card className="border-red-300 bg-red-50 mb-4">
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <Clock className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-bold text-red-900">
                    {arrears.length} tenant{arrears.length === 1 ? "" : "s"} behind on rent —{" "}
                    ${(arrears.reduce((a: number, t: any) => a + t.amountOwedCents, 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 0 })} outstanding
                  </p>
                  <ul className="text-sm text-red-800 mt-2 space-y-1">
                    {arrears.map((t: any) => (
                      <li key={t.leaseId} className="flex flex-wrap items-center justify-between gap-2">
                        <span><strong>{t.tenantName}</strong> · {t.propertyAddress}</span>
                        <span className="flex items-center gap-3">
                          <span className="font-mono">
                            {t.monthsBehind} mo · ${(t.amountOwedCents / 100).toLocaleString("en-US")}
                          </span>
                          <button
                            type="button"
                            onClick={() => setOfflinePayRow(t)}
                            className="text-xs font-semibold text-red-700 hover:text-red-900 underline underline-offset-2 whitespace-nowrap"
                          >
                            Paid offline?
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Record-offline-payment dialog for an arrears row */}
        <OfflinePaymentDialog row={offlinePayRow} onClose={() => setOfflinePayRow(null)} />

        {/* Active filter label */}
        {statusFilter && (
          <div className="flex items-center gap-2 mb-4 text-sm text-gray-600">
            <span className="font-medium">
              Showing: {statusFilter === "draft" ? "Drafts only" : "Signed / Active only"}
            </span>
            <button
              className="text-xs text-blue-600 hover:underline"
              onClick={() => setStatusFilter(null)}
            >
              Show all →
            </button>
          </div>
        )}

        {/* Leases List */}
        {!leases || leases.length === 0 ? (
          <Card className="text-center py-16">
            <CardContent>
              <FileText className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-700 mb-2">No leases yet</h3>
              <p className="text-gray-500 mb-4">Create your first lease. Once the tenant signs, payment links are sent automatically.</p>
              <Button onClick={() => setCreateOpen(true)} className="bg-[#1B2B5E] hover:bg-[#2D3F7C] text-white">
                <Plus className="w-4 h-4 mr-2" /> Create Lease
              </Button>
            </CardContent>
          </Card>
        ) : displayed.length === 0 ? (
          <Card className="text-center py-12">
            <CardContent>
              <p className="text-gray-500">No leases match this filter.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {displayed.map(lease => (
              <Card
                key={lease.id}
                className="hover:shadow-md transition-shadow cursor-pointer"
                onClick={() => {
                  if (lease.status === "draft") {
                    if ((lease as any).leaseDocumentId) {
                      navigate(`/leases/draft/${(lease as any).leaseDocumentId}`);
                    } else {
                      setEditLease(lease as any);
                    }
                  } else {
                    setSelectedLease(lease);
                  }
                }}
              >
                <CardContent className="py-4 px-5">
                  {/* Stack vertically on mobile, side-by-side on sm+ */}
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_COLORS[lease.status] ?? "bg-gray-100 text-gray-700"}`}>
                          {STATUS_LABELS[lease.status] ?? lease.status}
                        </span>
                        <span className="text-xs text-gray-400 uppercase">{lease.state}</span>
                        <span className="text-xs text-gray-400">{lease.leaseTerm?.replace(/_/g, " ")}</span>
                      </div>
                      <h3 className="font-semibold text-gray-900 truncate flex items-center gap-1">
                        <Users className="w-4 h-4 text-gray-400 shrink-0" />
                        {lease.tenantName}
                      </h3>
                      <p className="text-sm text-gray-500 flex items-center gap-1 mt-0.5">
                        <Home className="w-3 h-3 shrink-0" /> <span className="truncate">{lease.propertyAddress}</span>
                      </p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1">
                        <span className="text-xs text-gray-500 flex items-center gap-1">
                          <DollarSign className="w-3 h-3" /> {formatCents(lease.monthlyRent)}/mo
                        </span>
                        <span className="text-xs text-gray-500 flex items-center gap-1">
                          <Calendar className="w-3 h-3" /> Starts {lease.leaseStartDate}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:ml-4 sm:shrink-0">
                      {lease.status === "draft" && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1 text-xs flex-1 sm:flex-none"
                            onClick={e => {
                              e.stopPropagation();
                              setEditLease(lease as any);
                            }}
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </Button>
                          {(lease as any).leaseDocumentId ? (
                            <Button
                              size="sm"
                              className="bg-[#1B2B5E] text-white gap-1 text-xs flex-1 sm:flex-none"
                              onClick={e => {
                                e.stopPropagation();
                                navigate(`/leases/draft/${(lease as any).leaseDocumentId}`);
                              }}
                            >
                              <FileText className="w-3 h-3" /> Review & Send →
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              className="bg-[#1B2B5E] text-white gap-1 text-xs flex-1 sm:flex-none"
                              onClick={e => {
                                e.stopPropagation();
                                sendMutation.mutate({ leaseId: lease.id });
                              }}
                              disabled={sendMutation.isPending}
                            >
                              <Send className="w-3 h-3" /> Send
                            </Button>
                          )}
                        </>
                      )}
                      {["sent", "awaiting_payment"].includes(lease.status) && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1 text-xs flex-1 sm:flex-none border-amber-400 text-amber-700 hover:bg-amber-50"
                          onClick={e => {
                            e.stopPropagation();
                            resendMutation.mutate({ leaseId: lease.id });
                          }}
                          disabled={resendMutation.isPending}
                          title={lease.status === "sent" ? "Re-send the signing email" : "Re-send the payment reminder"}
                        >
                          <Send className="w-3 h-3" /> Resend
                        </Button>
                      )}
                      {/* Per-row Countersign — visible the moment the tenant signs.
                          New flow: landlord countersigns BEFORE payment link goes out.
                          Legacy "paid" leases (tenant paid first) also work. */}
                      {["tenant_signed", "awaiting_payment", "paid"].includes(lease.status) && !lease.landlordSignedAt && (
                        <Button
                          size="sm"
                          className="bg-[#4F46E5] hover:bg-[#e5961c] text-[#3A2410] font-bold gap-1 text-xs flex-1 sm:flex-none"
                          onClick={e => { e.stopPropagation(); setCountersignFor(lease); }}
                        >
                          <CheckCircle2 className="w-3 h-3" /> Sign
                        </Button>
                      )}
                      {lease.status !== "draft" && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1 text-xs flex-1 sm:flex-none"
                            onClick={e => { e.stopPropagation(); setEditFieldsLease(lease as any); }}
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1 text-xs flex-1 sm:flex-none"
                            onClick={e => { e.stopPropagation(); setSelectedLease(lease); }}
                          >
                            <ChevronRight className="w-3 h-3" /> Details
                          </Button>
                        </>
                      )}
                      {/* Per-row Delete — Pro-only on the server. Visible to all
                          landlords so they discover the capability; server
                          rejects with FORBIDDEN if they're not on Pro. */}
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1 text-xs flex-1 sm:flex-none border-red-200 text-red-600 hover:bg-red-50"
                        onClick={e => { e.stopPropagation(); setDeleteFor(lease); }}
                        title="Delete lease (Pro)"
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </Button>
                      <span className="text-xs text-gray-400 hidden sm:inline">
                        {new Date(lease.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Edit Lease Details Dialog */}
        {editLease && (
          <Dialog open={!!editLease} onOpenChange={() => setEditLease(null)}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Edit Lease Details</DialogTitle>
              </DialogHeader>
              <LeaseEditForm
                lease={editLease}
                onClose={() => { setEditLease(null); utils.leases.list.invalidate(); }}
              />
            </DialogContent>
          </Dialog>
        )}

        {/* Edit Fields Dialog — for sent/signed/active leases. Uses leases.update
            (no document re-render), unlike the draft-only LeaseEditForm above. */}
        {editFieldsLease && (
          <Dialog open={!!editFieldsLease} onOpenChange={() => setEditFieldsLease(null)}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Edit Lease — {editFieldsLease.tenantName}</DialogTitle>
              </DialogHeader>
              <LeaseFieldEditForm
                lease={editFieldsLease}
                onClose={() => setEditFieldsLease(null)}
                onSaved={() => { refetch(); utils.leases.list.invalidate(); }}
              />
            </DialogContent>
          </Dialog>
        )}

        {/* Lease Detail Dialog */}
        {selectedLease && (
          <Dialog open={!!selectedLease} onOpenChange={() => setSelectedLease(null)}>
            <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[#1B2B5E]" />
                  Lease — {selectedLease.tenantName}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="flex gap-2">
                  <span className={`text-xs font-medium px-2 py-1 rounded-full ${STATUS_COLORS[selectedLease.status] ?? "bg-gray-100 text-gray-700"}`}>
                    {STATUS_LABELS[selectedLease.status] ?? selectedLease.status}
                  </span>
                  <span className="text-xs font-medium px-2 py-1 rounded-full bg-gray-100 text-gray-700">
                    {selectedLease.state} — {selectedLease.leaseTerm?.replace(/_/g, " ")}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm">
                  {[
                    { label: "Tenant", value: selectedLease.tenantName },
                    { label: "Email", value: selectedLease.tenantEmail },
                    { label: "Property", value: selectedLease.propertyAddress },
                    { label: "Monthly Rent", value: formatCents(selectedLease.monthlyRent) },
                    { label: "Security Deposit", value: selectedLease.securityDeposit ? formatCents(selectedLease.securityDeposit) : "None" },
                    { label: "Lease Start", value: selectedLease.leaseStartDate },
                    { label: "Lease End", value: selectedLease.leaseEndDate ?? "Open-ended" },
                    { label: "Access", value: selectedLease.accessMethod?.replace(/_/g, " ") },
                  ].map(({ label, value }) => (
                    <div key={label}>
                      <p className="text-xs text-gray-500">{label}</p>
                      <p className="font-semibold text-gray-900">{value}</p>
                    </div>
                  ))}
                </div>

                {selectedLease.lockboxCode && (
                  <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                    <p className="text-xs text-green-700 font-semibold mb-1">Lockbox Code</p>
                    <p className="text-2xl font-black text-green-800 tracking-widest">{selectedLease.lockboxCode}</p>
                  </div>
                )}

                {selectedLease.accessInstructions && (
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                    <p className="text-xs text-blue-700 font-semibold mb-1">Access Instructions</p>
                    <p className="text-sm text-blue-800">{selectedLease.accessInstructions}</p>
                  </div>
                )}

                {/* Signature block — shows both parties' typed-name signatures
                    with date. A red warning surfaces if status is "signed" but
                    a signature artifact is missing (legacy data from before
                    typed-name capture was required). */}
                {(selectedLease.tenantSignedAt || selectedLease.landlordSignedAt || ["signed", "active"].includes(selectedLease.status)) && (
                  <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Signatures</p>

                    {/* Tenant */}
                    <div className="border-b border-gray-100 pb-3">
                      <p className="text-xs text-gray-500 mb-0.5">Tenant</p>
                      {selectedLease.tenantSignedAt ? (
                        <>
                          <p className="font-serif italic text-lg text-gray-900">
                            {(selectedLease as any).tenantSignatureName || <span className="text-amber-700 not-italic font-sans text-sm">(typed name not captured — pre-Nov 2026 signature)</span>}
                          </p>
                          <p className="text-xs text-gray-500">Signed {formatDate(selectedLease.tenantSignedAt)}</p>
                        </>
                      ) : (
                        <p className="text-sm text-gray-400 italic">Not yet signed</p>
                      )}
                    </div>

                    {/* Landlord */}
                    <div>
                      <p className="text-xs text-gray-500 mb-0.5">Landlord</p>
                      {selectedLease.landlordSignedAt ? (
                        <>
                          <p className="font-serif italic text-lg text-gray-900">
                            {(selectedLease as any).landlordSignatureName || <span className="text-amber-700 not-italic font-sans text-sm">(typed name not captured — pre-Nov 2026 signature)</span>}
                          </p>
                          <p className="text-xs text-gray-500">Countersigned {formatDate(selectedLease.landlordSignedAt)}</p>
                        </>
                      ) : (
                        <p className="text-sm text-gray-400 italic">Not yet countersigned</p>
                      )}
                    </div>

                    {/* Integrity warning — status says "fully executed" but
                        signatures aren't both on file, OR signatures exist
                        but were captured by the legacy (pre-typed-name)
                        flow so there's no real artifact on the document. */}
                    {["signed", "active"].includes(selectedLease.status) &&
                      (!selectedLease.tenantSignedAt || !selectedLease.landlordSignedAt) && (
                      <div className="mt-2 rounded-md bg-red-50 border border-red-200 p-2.5 text-xs text-red-800">
                        <strong>Signature mismatch:</strong> Status shows fully executed but a signature timestamp is missing.
                      </div>
                    )}
                    {["signed", "active"].includes(selectedLease.status) &&
                      selectedLease.tenantSignedAt && selectedLease.landlordSignedAt &&
                      (!(selectedLease as any).tenantSignatureName || !(selectedLease as any).landlordSignatureName) && (
                      <div className="mt-2 rounded-md bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-900">
                        <strong>Legacy signature:</strong> This lease was signed before typed-name capture was required, so there's no visible signature on the document. Reset to draft and re-sign to get a real artifact.
                      </div>
                    )}
                  </div>
                )}

                {/* Tenant info + admin actions — always available so a landlord
                    can retarget the email or unwind a lease that's in a bad
                    state. */}
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs flex-1 sm:flex-none"
                    onClick={() => {
                      setEditTenantName(selectedLease.tenantName ?? "");
                      setEditTenantEmail(selectedLease.tenantEmail ?? "");
                      setEditTenantFor(selectedLease);
                    }}
                  >
                    <Pencil className="w-3 h-3" /> Edit tenant name / email
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs flex-1 sm:flex-none border-red-300 text-red-700 hover:bg-red-50"
                    onClick={() => {
                      setResetReason("");
                      setResetFor(selectedLease);
                    }}
                  >
                    <Trash2 className="w-3 h-3" /> Reset to draft
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs flex-1 sm:flex-none border-red-500 bg-red-50 text-red-800 hover:bg-red-100"
                    onClick={() => setDeleteFor(selectedLease)}
                  >
                    <Trash2 className="w-3 h-3" /> Delete lease
                  </Button>
                </div>

                {/* Review the lease document at any stage after draft. The
                    /leases/draft/<id> route renders the document for any
                    status — read-only once sent/signed. */}
                {selectedLease.status !== "draft" && (selectedLease as any).leaseDocumentId && (
                  <Button
                    variant="outline"
                    className="w-full gap-2"
                    onClick={() => {
                      setSelectedLease(null);
                      navigate(`/leases/draft/${(selectedLease as any).leaseDocumentId}`);
                    }}
                  >
                    <FileText className="w-4 h-4" />
                    Review Lease Document
                  </Button>
                )}

                {/* Duplicate — clones the property/terms into a new draft so
                    the landlord can quickly re-rent the unit to a new tenant. */}
                <Button
                  variant="outline"
                  className="w-full gap-2"
                  onClick={() => duplicateMutation.mutate({ leaseId: selectedLease.id })}
                  disabled={duplicateMutation.isPending}
                >
                  <FileText className="w-4 h-4" />
                  {duplicateMutation.isPending ? "Duplicating..." : "Duplicate as new draft"}
                </Button>

                {selectedLease.status !== "draft" && (
                  <Button
                    variant="outline"
                    className="w-full gap-2"
                    onClick={() => {
                      const l = selectedLease;
                      setSelectedLease(null);
                      setEditFieldsLease(l);
                    }}
                  >
                    <Pencil className="w-4 h-4" /> Edit lease details
                  </Button>
                )}

                {selectedLease.status === "draft" && (
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      className="flex-1 gap-2"
                      onClick={() => {
                        if ((selectedLease as any).leaseDocumentId) {
                          setSelectedLease(null);
                          navigate(`/leases/draft/${(selectedLease as any).leaseDocumentId}`);
                        } else {
                          generateDocMutation.mutate({ leaseId: selectedLease.id });
                        }
                      }}
                      disabled={generateDocMutation.isPending}
                    >
                      <FileText className="w-4 h-4" />
                      {generateDocMutation.isPending ? "Generating..." : "Review Lease →"}
                    </Button>
                    <Button
                      variant="outline"
                      className="gap-2"
                      onClick={() => {
                        setSelectedLease(null);
                        setEditLease(selectedLease);
                      }}
                    >
                      <Pencil className="w-4 h-4" /> Edit
                    </Button>
                  </div>
                )}

                {selectedLease.status === "draft" && (
                  <Button
                    className="w-full bg-[#1B2B5E] hover:bg-[#2D3F7C] text-white gap-2"
                    onClick={() => {
                      sendMutation.mutate({ leaseId: selectedLease.id });

                    }}
                    disabled={sendMutation.isPending}
                  >
                    <Send className="w-4 h-4" />
                    {sendMutation.isPending ? "Sending..." : "Send to Tenant for Signature"}
                  </Button>
                )}

                {selectedLease.status === "sent" && (
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-center">
                    <Clock className="w-5 h-5 text-blue-600 mx-auto mb-1" />
                    <p className="text-sm font-semibold text-blue-800">Awaiting Tenant Signature</p>
                    <p className="text-xs text-blue-600">Tenant will be prompted to sign at the link sent to their email.</p>
                  </div>
                )}

                {selectedLease.status === "awaiting_payment" && (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-3">
                    <div className="flex items-start gap-2">
                      <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-amber-900">Awaiting Payment</p>
                        <p className="text-xs text-amber-800 mt-0.5">
                          Keycove auto-collects via Stripe + emails you when payment clears. If the tenant paid you
                          directly via Zelle, Venmo, Cash App, ACH, check, money order, or cash, confirm receipt below
                          to queue key pickup for your approval.
                        </p>
                        <ul className="text-xs text-amber-800 mt-2 space-y-0.5">
                          <li>• First month's rent: {selectedLease.firstMonthPaid ? "✅ paid" : "⏳ pending"}</li>
                          {(selectedLease.securityDeposit ?? 0) > 0 && (
                            <li>• Security deposit: {selectedLease.depositPaid ? "✅ paid" : "⏳ pending"}</li>
                          )}
                        </ul>
                      </div>
                    </div>

                    {(!selectedLease.firstMonthPaid || ((selectedLease.securityDeposit ?? 0) > 0 && !selectedLease.depositPaid)) && (
                      <div className="border-t border-amber-200 pt-3 space-y-2">
                        <Label className="text-xs font-semibold text-amber-900">Confirm off-platform payment</Label>
                        <select
                          className="w-full text-xs border border-amber-300 rounded px-2 py-1.5 bg-white"
                          value={payMethod}
                          onChange={(e) => setPayMethod(e.target.value)}
                        >
                          <option value="Keycove">Keycove platform</option>
                          <option value="ACH / direct deposit">ACH / direct deposit</option>
                          <option value="Zelle">Zelle</option>
                          <option value="Venmo">Venmo</option>
                          <option value="Cash App">Cash App</option>
                          <option value="Check">Check</option>
                          <option value="Money order">Money order</option>
                          <option value="Cash">Cash</option>
                        </select>
                        <div className="grid grid-cols-3 gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs h-8"
                            disabled={selectedLease.firstMonthPaid === 1 || confirmPaymentMutation.isPending}
                            onClick={() => confirmPaymentMutation.mutate({ leaseId: selectedLease.id, kind: "rent", method: payMethod })}
                          >
                            Rent received
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs h-8"
                            disabled={(selectedLease.securityDeposit ?? 0) === 0 || selectedLease.depositPaid === 1 || confirmPaymentMutation.isPending}
                            onClick={() => confirmPaymentMutation.mutate({ leaseId: selectedLease.id, kind: "deposit", method: payMethod })}
                          >
                            Deposit received
                          </Button>
                          <Button
                            size="sm"
                            className="text-xs h-8 bg-amber-600 hover:bg-amber-700 text-white"
                            disabled={confirmPaymentMutation.isPending}
                            onClick={() => confirmPaymentMutation.mutate({ leaseId: selectedLease.id, kind: "both", method: payMethod })}
                          >
                            Both received
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {selectedLease.status==="paid" && selectedLease.landlordSignedAt && <section className="p-4 rounded-xl border space-y-3">
                  <strong>Review move-in access</strong>
                  <p className="text-sm">Verify funds, recipient and move-in timing before approval. The tenant can see instructions immediately after approval. Email contains only a portal link and property details.</p>
                  <label className="block">Access method
                    <select className="block w-full border p-3 rounded" value={useBox?"lockbox":"key_pickup"} onChange={e=>setUseBox(e.target.value==="lockbox")}>
                      <option value="key_pickup">Key pickup</option><option value="lockbox">Lockbox</option>
                    </select>
                  </label>
                  {useBox&&<label className="block">Confirm lockbox code
                    <Input maxLength={50} autoComplete="off" value={boxCode} onChange={e=>setBoxCode(e.target.value)}/>
                  </label>}
                  <textarea aria-label="Move-in instructions" maxLength={1000} className="w-full border p-3 rounded" placeholder={useBox?"Lockbox location and access time":"Pickup location, date, time and contact"} value={pickup} onChange={e=>setPickup(e.target.value)}/>
                  <Button className="w-full" disabled={pickup.trim().length<8||(useBox&&!boxCode.trim())||release.isPending} onClick={()=>{
                    if(window.confirm("Release "+(useBox?"the lockbox code and instructions":"pickup instructions")+" now to the private portal for "+selectedLease.tenantEmail+" and email a sign-in link?")) release.mutate({leaseId:selectedLease.id,instructions:pickup,confirm:true,method:useBox?"lockbox":"key_pickup",code:useBox?boxCode:undefined})
                  }}>Approve and send instructions</Button>
                </section>}

                {/* Monthly rent ledger — shows for any lease that's reached
                    paid/signed/active so the landlord can see autopay history
                    and record off-platform payments. */}
                {["paid", "signed", "active"].includes(selectedLease.status) && (
                  <RentLedgerPanel lease={selectedLease} />
                )}
              </div>
            </DialogContent>
          </Dialog>
        )}

        {/* Edit tenant info dialog — retarget email / fix typo. Works on any
            lease status. Server-side `update` validates the email format. */}
        {editTenantFor && (
          <Dialog open={!!editTenantFor} onOpenChange={() => setEditTenantFor(null)}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Edit tenant name / email</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                <div className="rounded-md bg-blue-50 border border-blue-200 p-3 text-xs text-blue-900">
                  Changing the email here updates where the signing & payment links go.
                  If the lease has already been sent, use <strong>Resend</strong> on the lease
                  card afterward to deliver to the new address.
                </div>
                <div>
                  <Label className="text-sm font-semibold text-gray-700 mb-1.5">Tenant Name *</Label>
                  <Input
                    value={editTenantName}
                    onChange={e => setEditTenantName(e.target.value)}
                    placeholder="Full name"
                  />
                </div>
                <div>
                  <Label className="text-sm font-semibold text-gray-700 mb-1.5">Tenant Email *</Label>
                  <Input
                    type="email"
                    value={editTenantEmail}
                    onChange={e => setEditTenantEmail(e.target.value)}
                    placeholder="tenant@email.com"
                    autoComplete="off"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <Button variant="outline" className="flex-1" onClick={() => setEditTenantFor(null)}>
                    Cancel
                  </Button>
                  <Button
                    className="flex-1 bg-[#1B2B5E] text-white"
                    disabled={
                      editTenantMutation.isPending
                      || editTenantName.trim().length < 2
                      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editTenantEmail.trim())
                    }
                    onClick={() => {
                      editTenantMutation.mutate({
                        leaseId: editTenantFor.id,
                        tenantName: editTenantName.trim(),
                        tenantEmail: editTenantEmail.trim(),
                      });
                    }}
                  >
                    {editTenantMutation.isPending ? "Saving..." : "Save"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}

        {/* Reset-to-draft dialog — destructive escape hatch. Clears every
            signature timestamp + payment flag and returns status to "draft".
            Stripe customer/subscription IDs are intentionally preserved on
            the row so a tenant who already authorised autopay isn't
            double-charged on resend; if you're sending to a NEW tenant,
            duplicate the lease instead. */}
        {resetFor && (
          <Dialog open={!!resetFor} onOpenChange={() => setResetFor(null)}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="text-red-700">Reset lease to draft?</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                <div className="rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-900">
                  <p className="font-semibold mb-1">This clears:</p>
                  <ul className="list-disc ml-5 text-xs space-y-0.5">
                    <li>Tenant + landlord signatures and timestamps</li>
                    <li>First-month and security-deposit payment flags</li>
                    <li>Status — returns to <strong>Draft</strong></li>
                  </ul>
                  <p className="text-xs mt-2">An audit line is appended to the lease notes. The lease itself is not deleted; you can re-send when ready.</p>
                </div>
                <div>
                  <Label className="text-sm font-semibold text-gray-700 mb-1.5">Reason (optional, saved to notes)</Label>
                  <Input
                    value={resetReason}
                    onChange={e => setResetReason(e.target.value)}
                    placeholder="e.g. Wrong tenant email — retargeting"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <Button variant="outline" className="flex-1" onClick={() => setResetFor(null)}>
                    Cancel
                  </Button>
                  <Button
                    className="flex-1 bg-red-600 hover:bg-red-700 text-white"
                    disabled={resetMutation.isPending}
                    onClick={() => {
                      resetMutation.mutate({
                        leaseId: resetFor.id,
                        reason: resetReason.trim() || undefined,
                      });
                    }}
                  >
                    {resetMutation.isPending ? "Resetting..." : "Yes, reset to draft"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}

        {/* Hard-delete dialog — permanently removes the lease + all dependent
            rows (documents, payments, audit log). Requires typing DELETE to
            confirm. Pro-only on the server. */}
        {deleteFor && (
          <Dialog open={!!deleteFor} onOpenChange={() => { setDeleteFor(null); setDeleteConfirmText(""); }}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="text-red-700">Permanently delete lease?</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                <div className="rounded-md bg-red-50 border border-red-300 p-3 text-sm text-red-900">
                  <p className="font-semibold mb-1">This will permanently delete:</p>
                  <ul className="list-disc ml-5 text-xs space-y-0.5">
                    <li>The lease agreement record</li>
                    <li>The rendered lease document</li>
                    <li>All recorded rent payments for this lease</li>
                    <li>All audit log entries</li>
                  </ul>
                  <p className="text-xs mt-2 font-semibold">This action cannot be undone.</p>
                </div>
                <div>
                  <Label className="text-sm font-semibold text-gray-700 mb-1.5">Type DELETE to confirm</Label>
                  <Input
                    value={deleteConfirmText}
                    onChange={e => setDeleteConfirmText(e.target.value)}
                    placeholder="DELETE"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <Button variant="outline" className="flex-1" onClick={() => { setDeleteFor(null); setDeleteConfirmText(""); }}>
                    Cancel
                  </Button>
                  <Button
                    className="flex-1 bg-red-700 hover:bg-red-800 text-white"
                    disabled={deleteMutation.isPending || deleteConfirmText.trim() !== "DELETE"}
                    onClick={() => deleteMutation.mutate({ leaseId: deleteFor.id })}
                  >
                    {deleteMutation.isPending ? "Deleting..." : "Yes, delete permanently"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}

        {/* Countersign dialog — landlord types their full legal name as a
            legally binding electronic signature before status flips to
            "signed". Stored in landlordSignatureName so the document and
            dashboard can render a real artifact, not just a status flag. */}
        {countersignFor && (
          <Dialog open={!!countersignFor} onOpenChange={() => setCountersignFor(null)}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Countersign — Execute Lease</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                <div className="rounded-md bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
                  <p className="font-semibold mb-1">{countersignFor.propertyAddress}</p>
                  <p className="text-xs">
                    Tenant <strong>{countersignFor.tenantName}</strong> has signed. Type your full legal name below to countersign.
                    {(countersignFor.firstMonthPaid ?? 0) === 1 && (((countersignFor.securityDeposit ?? 0) === 0) || (countersignFor.depositPaid ?? 0) === 1)
                      ? <> Payment is already on file — after you sign, review and approve key pickup separately.</>
                      : <> After you sign, Keycove will email the tenant a <strong>payment link</strong> for first month&apos;s rent{((countersignFor.securityDeposit ?? 0) > 0) ? " + security deposit" : ""}.</>
                    }
                  </p>
                </div>
                <div>
                  <Label className="text-sm font-semibold text-gray-700 mb-1.5">Your Full Legal Name *</Label>
                  <Input
                    type="text"
                    autoFocus
                    placeholder="e.g. Jordan Smith"
                    value={countersignName}
                    onChange={e => setCountersignName(e.target.value)}
                    className="rounded-xl font-serif italic text-lg"
                    autoComplete="off"
                  />
                  <p className="text-xs text-gray-500 mt-1">This typed name is your legally binding electronic signature and will appear on the executed lease.</p>
                </div>
                <div className="flex gap-2 pt-2">
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={() => setCountersignFor(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    className="flex-1 bg-[#4F46E5] hover:bg-[#e5961c] text-[#3A2410] font-bold gap-2"
                    disabled={countersignName.trim().length < 2 || landlordSignMutation.isPending}
                    onClick={async () => {
                      try {
                        await landlordSignMutation.mutateAsync({
                          leaseId: countersignFor.id,
                          signatureName: countersignName.trim(),
                        });
                        setCountersignFor(null);
                        setSelectedLease(null);
                      } catch {/* toast handled in onError */}
                    }}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {landlordSignMutation.isPending ? "Countersigning..." : "Sign & Execute"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </DashboardLayout>
  );
}

const STATUS_PILL: Record<string, string> = {
  paid: "bg-emerald-100 text-emerald-800",
  late: "bg-red-100 text-red-800",
  pending: "bg-amber-100 text-amber-800",
  skipped: "bg-gray-100 text-gray-600",
  partial: "bg-orange-100 text-orange-800",
};

function fmtPeriod(period: string) {
  const [y, m] = period.split("-");
  if (!y || !m) return period;
  const d = new Date(Date.UTC(parseInt(y), parseInt(m) - 1, 1));
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
}

function currentPeriod(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

const PAYMENT_METHODS = ["Keycove", "ACH / direct deposit", "Zelle", "Venmo", "Cash App", "Check", "Money order", "Cash"];

function RentLedgerPanel({ lease }: { lease: any }) {
  const utils = trpc.useContext();
  const { data: payments, isLoading } = (trpc as any).leases.listRentPayments.useQuery(
    { leaseId: lease.id },
    { retry: false }
  );

  // Which period row has the "Record" form open
  const [recordingPeriod, setRecordingPeriod] = useState<string | null>(null);
  // Which payment id has the "Edit" form open
  const [editingId, setEditingId] = useState<number | null>(null);
  // Shared form state (used by both record + edit forms)
  const [formAmount, setFormAmount] = useState("");
  const [formMethod, setFormMethod] = useState("Zelle");
  const [formNote, setFormNote] = useState("");
  const [formStatus, setFormStatus] = useState("paid");

  const invalidate = () => {
    (utils as any).leases.listRentPayments.invalidate({ leaseId: lease.id });
    (utils as any).leases.arrearsByLandlord.invalidate();
  };

  const recordMutation = (trpc as any).leases.recordRentPayment.useMutation({
    onSuccess: () => { toast.success("Payment recorded"); setRecordingPeriod(null); invalidate(); },
    onError: (e: any) => toast.error(e.message),
  });
  const editMutation = (trpc as any).leases.editRentPayment.useMutation({
    onSuccess: () => { toast.success("Payment updated"); setEditingId(null); invalidate(); },
    onError: (e: any) => toast.error(e.message),
  });

  // Adjust the tenant's NEXT autopay charge (one-off concession/surcharge).
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustAmount, setAdjustAmount] = useState((lease.monthlyRent / 100).toString());
  const [adjustReason, setAdjustReason] = useState("");
  const adjustMutation = (trpc as any).leases.adjustNextRent.useMutation({
    onSuccess: (r: any) => { toast.success(r?.message ?? "Next charge adjusted"); setAdjustOpen(false); setAdjustReason(""); },
    onError: (e: any) => toast.error(e.message),
  });

  // Build lookup: periodMonth → payment record
  const paymentMap: Record<string, any> = Object.fromEntries(
    (payments ?? []).map((p: any) => [p.periodMonth, p])
  );

  // Generate every month from leaseStartDate → today (most recent first)
  const expectedMonths: string[] = [];
  if (lease.leaseStartDate) {
    const start = new Date(`${lease.leaseStartDate}T12:00:00Z`);
    if (!Number.isNaN(start.getTime())) {
      const today = new Date();
      const cur = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
      const cutoff = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
      while (cur.getTime() <= cutoff.getTime()) {
        expectedMonths.push(`${cur.getUTCFullYear()}-${String(cur.getUTCMonth() + 1).padStart(2, "0")}-01`);
        cur.setUTCMonth(cur.getUTCMonth() + 1);
      }
      expectedMonths.reverse();
    }
  }

  const unpaidCount = expectedMonths.filter(m => paymentMap[m]?.status !== "paid").length;
  const totalCollected = (payments ?? [])
    .filter((p: any) => p.status === "paid")
    .reduce((s: number, p: any) => s + (p.paidAmountCents ?? p.amountCents), 0);

  function openRecord(period: string) {
    setEditingId(null);
    setRecordingPeriod(period);
    setFormAmount((lease.monthlyRent / 100).toString());
    setFormMethod("Zelle");
    setFormNote("");
  }
  function openEdit(p: any) {
    setRecordingPeriod(null);
    setEditingId(p.id);
    setFormStatus(p.status);
    setFormAmount(((p.paidAmountCents ?? p.amountCents) / 100).toString());
    setFormMethod(p.paymentMethod ?? "Zelle");
    setFormNote(p.notes ?? "");
  }

  // Extra records for periods outside the expected range (pre-lease or future)
  const extraPayments = (payments ?? []).filter((p: any) => !expectedMonths.includes(p.periodMonth));

  return (
    <div className="border border-gray-200 rounded-lg p-3 space-y-3">
      <div className="flex items-center gap-2">
        <DollarSign className="w-4 h-4 text-[#1B2B5E]" />
        <h4 className="font-semibold text-gray-900 text-sm">Rent Ledger</h4>
        {lease.autopayEnabled === 1 && (
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">AUTOPAY</span>
        )}
        {totalCollected > 0 && (
          <span className="ml-auto text-xs text-gray-500">
            ${(totalCollected / 100).toLocaleString("en-US")} collected
          </span>
        )}
      </div>

      {/* One-off adjustment to the next autopay charge — e.g. a partial-rent
          concession for a single month. Only meaningful when autopay is live. */}
      {lease.autopayEnabled === 1 && (
        <div className="rounded border border-indigo-100 bg-indigo-50/60 p-2.5">
          {!adjustOpen ? (
            <button
              type="button"
              className="text-xs font-medium text-indigo-700 hover:text-indigo-900 flex items-center gap-1"
              onClick={() => { setAdjustAmount((lease.monthlyRent / 100).toString()); setAdjustOpen(true); }}
            >
              <Pencil className="w-3 h-3" /> Adjust next month's charge
            </button>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] text-indigo-900">
                Set the amount to charge on the <strong>next</strong> autopay cycle. Normal
                rent is ${(lease.monthlyRent / 100).toLocaleString("en-US")}/mo — this changes
                only the next invoice, not the recurring amount.
              </p>
              <div className="flex gap-2">
                <div className="flex-1">
                  <Label className="text-[10px] text-gray-600">Next charge ($)</Label>
                  <Input
                    type="number"
                    min="0"
                    value={adjustAmount}
                    onChange={e => setAdjustAmount(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="flex-1">
                  <Label className="text-[10px] text-gray-600">Reason (optional)</Label>
                  <Input
                    value={adjustReason}
                    onChange={e => setAdjustReason(e.target.value)}
                    placeholder="e.g. Prorated / concession"
                    className="h-8 text-xs"
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs flex-1"
                  onClick={() => { setAdjustOpen(false); setAdjustReason(""); }}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  className="h-7 text-xs flex-1 bg-indigo-600 hover:bg-indigo-700 text-white"
                  disabled={adjustMutation.isPending || adjustAmount === "" || parseFloat(adjustAmount) < 0}
                  onClick={() => adjustMutation.mutate({
                    leaseId: lease.id,
                    adjustedAmountCents: Math.round(parseFloat(adjustAmount) * 100),
                    reason: adjustReason.trim() || undefined,
                  })}
                >
                  {adjustMutation.isPending ? "Applying…" : "Apply to next charge"}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {unpaidCount > 0 && (
        <div className="bg-red-50 border border-red-200 rounded p-2 text-xs text-red-900">
          <strong>{unpaidCount} month{unpaidCount === 1 ? "" : "s"} unpaid</strong>
          {" · "}${((unpaidCount * lease.monthlyRent) / 100).toLocaleString("en-US")} outstanding
        </div>
      )}
      {unpaidCount === 0 && expectedMonths.length > 0 && (
        <div className="bg-emerald-50 border border-emerald-200 rounded p-2 text-xs text-emerald-900">
          All months paid — current
        </div>
      )}

      {isLoading ? (
        <p className="text-xs text-gray-500">Loading…</p>
      ) : (
        <div className="space-y-1 max-h-80 overflow-y-auto -mx-1 px-1">
          {expectedMonths.length === 0 && (
            <p className="text-xs text-gray-400 text-center py-2">Add a lease start date to track monthly payments.</p>
          )}

          {expectedMonths.map(period => {
            const p = paymentMap[period];
            const isPaid = p?.status === "paid";
            const isEditing = p && editingId === p.id;
            const isRecording = recordingPeriod === period;

            return (
              <div key={period} className={`rounded border ${isPaid ? "border-gray-100 bg-white" : "border-red-100 bg-red-50"}`}>
                {/* Month row */}
                <div className="flex items-center gap-2 px-2.5 py-2 text-xs">
                  <span className="font-mono text-gray-700 w-[72px] shrink-0">{fmtPeriod(period)}</span>
                  {p ? (
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${STATUS_PILL[p.status] ?? "bg-gray-100"}`}>
                      {p.status}
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-100 text-red-800">unpaid</span>
                  )}
                  <span className="text-gray-500 flex-1 truncate">
                    {p
                      ? `$${((p.paidAmountCents ?? p.amountCents) / 100).toLocaleString("en-US")}${p.paymentMethod ? ` · ${p.paymentMethod}` : ""}`
                      : `$${(lease.monthlyRent / 100).toLocaleString("en-US")} due`
                    }
                  </span>
                  {p ? (
                    <button
                      className="text-[10px] text-blue-600 hover:underline shrink-0 flex items-center gap-0.5"
                      onClick={() => isEditing ? setEditingId(null) : openEdit(p)}
                    >
                      <Pencil className="w-2.5 h-2.5" />
                      {isEditing ? "Cancel" : "Edit"}
                    </button>
                  ) : (
                    <button
                      className="text-[10px] text-[#1B2B5E] font-semibold hover:underline shrink-0"
                      onClick={() => isRecording ? setRecordingPeriod(null) : openRecord(period)}
                    >
                      {isRecording ? "Cancel" : "Mark Paid"}
                    </button>
                  )}
                </div>

                {/* Inline "Record Payment" form */}
                {isRecording && (
                  <div className="bg-white border-t border-gray-200 p-2.5 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-[10px]">Amount ($)</Label>
                        <Input value={formAmount} onChange={e => setFormAmount(e.target.value)} className="h-7 text-xs" />
                      </div>
                      <div>
                        <Label className="text-[10px]">Method</Label>
                        <select className="w-full text-xs border border-gray-300 rounded px-2 py-1 bg-white h-7" value={formMethod} onChange={e => setFormMethod(e.target.value)}>
                          {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                        </select>
                      </div>
                    </div>
                    <Input value={formNote} onChange={e => setFormNote(e.target.value)} placeholder="Note (optional)" className="h-7 text-xs" />
                    <Button
                      size="sm"
                      className="w-full bg-[#1B2B5E] hover:bg-[#2D3F7C] text-white text-xs h-7"
                      disabled={recordMutation.isPending || !parseFloat(formAmount)}
                      onClick={() => recordMutation.mutate({
                        leaseId: lease.id,
                        periodMonth: period,
                        amountCents: Math.round(parseFloat(formAmount) * 100),
                        method: formMethod,
                        note: formNote || undefined,
                      })}
                    >
                      {recordMutation.isPending ? "Saving…" : "Save Payment"}
                    </Button>
                  </div>
                )}

                {/* Inline "Edit" form */}
                {isEditing && (
                  <div className="bg-white border-t border-gray-200 p-2.5 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-[10px]">Status</Label>
                        <select className="w-full text-xs border border-gray-300 rounded px-2 py-1 bg-white h-7" value={formStatus} onChange={e => setFormStatus(e.target.value)}>
                          {["pending", "paid", "late", "skipped", "partial"].map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div>
                        <Label className="text-[10px]">Amount ($)</Label>
                        <Input value={formAmount} onChange={e => setFormAmount(e.target.value)} className="h-7 text-xs" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-[10px]">Method</Label>
                        <select className="w-full text-xs border border-gray-300 rounded px-2 py-1 bg-white h-7" value={formMethod} onChange={e => setFormMethod(e.target.value)}>
                          {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                        </select>
                      </div>
                      <div>
                        <Label className="text-[10px]">Note</Label>
                        <Input value={formNote} onChange={e => setFormNote(e.target.value)} className="h-7 text-xs" />
                      </div>
                    </div>
                    <Button
                      size="sm"
                      className="w-full bg-[#1B2B5E] hover:bg-[#2D3F7C] text-white text-xs h-7"
                      disabled={editMutation.isPending}
                      onClick={() => editMutation.mutate({
                        paymentId: p.id,
                        status: formStatus as any,
                        paidAmountCents: parseFloat(formAmount) ? Math.round(parseFloat(formAmount) * 100) : undefined,
                        paymentMethod: formMethod,
                        notes: formNote || undefined,
                      })}
                    >
                      {editMutation.isPending ? "Saving…" : "Update"}
                    </Button>
                  </div>
                )}
              </div>
            );
          })}

          {/* Extra payment records outside the expected range */}
          {extraPayments.map((p: any) => (
            <div key={p.id} className="flex items-center gap-2 px-2.5 py-2 text-xs border border-gray-100 rounded bg-white">
              <span className="font-mono text-gray-700 w-[72px] shrink-0">{fmtPeriod(p.periodMonth)}</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${STATUS_PILL[p.status] ?? "bg-gray-100"}`}>{p.status}</span>
              <span className="text-gray-500">${((p.paidAmountCents ?? p.amountCents) / 100).toLocaleString("en-US")}{p.paymentMethod ? ` · ${p.paymentMethod}` : ""}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
