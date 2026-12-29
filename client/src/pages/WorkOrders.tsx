import {FormMic} from "@/components/ListingMic";
import { useState,useEffect,useRef } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import DashboardLayout from "@/components/DashboardLayout";
import {
  Wrench, Plus, AlertTriangle, Clock, CheckCircle2,
  Truck, Bot, Search, ChevronRight, Phone, Mail, MapPin,
  Send, DollarSign, Users, RefreshCw, ThumbsUp, XCircle, RotateCcw,
} from "lucide-react";

const STATUS_COLORS: Record<string, string> = {
  open: "bg-yellow-100 text-yellow-800",
  dispatched: "bg-blue-100 text-blue-800",
  vendor_confirmed: "bg-purple-100 text-purple-800",
  in_progress: "bg-orange-100 text-orange-800",
  resolved: "bg-green-100 text-green-800",
  cancelled: "bg-gray-100 text-gray-700",
};

const PRIORITY_COLORS: Record<string, string> = {
  low: "bg-gray-100 text-gray-700",
  medium: "bg-blue-100 text-blue-800",
  high: "bg-orange-100 text-orange-800",
  emergency: "bg-red-100 text-red-800",
};

const BID_STATUS_COLORS: Record<string, string> = {
  sent: "bg-gray-100 text-gray-700",
  viewed: "bg-yellow-100 text-yellow-800",
  accepted: "bg-green-100 text-green-800",
  declined: "bg-red-100 text-red-800",
  no_response: "bg-gray-100 text-gray-500",
};

const CATEGORIES = [
  "plumbing", "electrical", "hvac", "appliance",
  "structural", "pest_control", "cleaning", "landscaping", "other"
] as const;

function formatDollars(cents: number) {
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 0 })}`;
}

export default function WorkOrders() {
  const { user, isAuthenticated } = useAuth();
  const [, navigate] = useLocation();
  const [createOpen, setCreateOpen] = useState(false);
  const settings = trpc.marketplace.getMySubscription.useQuery(undefined,{enabled:isAuthenticated});
  const roundRobin = settings.data?.roundRobinEnabled === 1;
  const [findVendorOpen, setFindVendorOpen] = useState(false);
  const [openedOrder, setSelectedOrder] = useState<any>(null);
  const [findVendorData, setFindVendorData] = useState({ trade: "", city: "", state: "" });
  const [aiOutreach, setAiOutreach] = useState("");
  const [foundVendors, setFoundVendors] = useState<Array<{ name: string; phone: string; address: string; rating?: number; website?: string }>>([]);
  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "other",
    priority: "medium" as "low" | "medium" | "high" | "emergency",
    propertyAddress: "",
    tenantName: "",
    tenantEmail: "",
    tenantPhone: "",
    vendorId: undefined as number | undefined,
  });

  const { data: workOrders, refetch } = trpc.workOrders.list.useQuery(undefined, {
    enabled: isAuthenticated,
    retry: false,
  });
  const selectedOrder = workOrders?.find(o=>o.id===openedOrder?.id) ?? openedOrder;
  const focus=useRef(Number(new URLSearchParams(window.location.search).get("focus")));
  useEffect(()=>{
    if(!focus.current||!workOrders)return;
    const target=workOrders.find(row=>row.id===focus.current);
    if(target)setSelectedOrder(target);
    focus.current=0;
  },[workOrders]);


  const { data: vendors } = trpc.vendors.list.useQuery(undefined, {
    enabled: isAuthenticated,
    retry: false,
  });

  // Query bids for selected work order
  const { data: bids, refetch: refetchBids } = trpc.workOrders.listBids.useQuery(
    { workOrderId: selectedOrder?.id ?? 0 },
    { enabled: !!selectedOrder?.id && isAuthenticated, retry: false }
  );

  const createMutation = trpc.workOrders.create.useMutation({
    onSuccess: (data, input) => {
      if(input.vendorId && !data.dispatched) toast.warning("Work order saved. Vendor email failed. Open the order and choose Resend link.");
      else toast.success("Work order created", {
        description: data.aiSummary ? `AI: ${data.aiSummary.slice(0, 80)}...` : "Work order submitted.",
      });
      setCreateOpen(false);
      setForm({ title: "", description: "", category: "other", priority: "medium", propertyAddress: "", tenantName: "", tenantEmail: "", tenantPhone: "", vendorId: undefined });
      refetch();
    },
    onError: (e) => toast.error(e.message),
  });

  const updateMutation = trpc.workOrders.update.useMutation({
    onSuccess: () => { toast.success("Work order updated"); refetch(); },
    onError: (e) => toast.error(e.message),
  });

  const findVendorMutation = trpc.workOrders.findVendor.useMutation({
    onSuccess: (data) => {
      setAiOutreach(data.outreachEmail);
      setFoundVendors(data.vendors ?? []);
      toast.info(`${data.vendors.length} contractors found. ${data.emailed ? "Research email accepted for delivery." : "Research email unavailable."} No vendor contacted.`);
      refetch();
    },
    onError: (e) => toast.error(e.message),
  });

  const dispatchAllMutation = trpc.workOrders.dispatchToAll.useMutation({
    onSuccess: (data) => {
      if(data.failed) toast.warning(`${data.dispatched} accepted for delivery, ${data.failed} failed. Use Resend link to retry.`);
      else toast.success(`${data.dispatched} vendor emails accepted for delivery.`);
      refetch();
      refetchBids();
    },
    onError: (e) => toast.error(e.message),
  });

  const approveVendorMutation = trpc.workOrders.approveVendor.useMutation({
    onSuccess: (data) => {
      if(data.notified) toast.success("Vendor approved. Approval email accepted for delivery.");
      else toast.warning("Approved. Vendor email failed. Use Resend link.");
      refetch();
      refetchBids();
    },
    onError: (e) => toast.error(e.message),
  });

  const setRoundRobinMutation = trpc.marketplace.setRoundRobin.useMutation({
    onSuccess: (_, vars) => {
      void settings.refetch();
      toast.success(vars.enabled ? "Round Robin enabled — vendors rotated one at a time" : "Round Robin off — all vendors notified at once");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const approveCompletionMutation = trpc.workOrders.approveCompletion.useMutation({
    onSuccess: () => {
      toast.success("Completion approved. Arrange payment directly with the vendor.");
      refetch();
      refetchBids();
    },
    onError: (e) => toast.error(e.message),
  });

  const resendMutation = trpc.workOrders.resend.useMutation({
    onSuccess: data => {
      if(data.accepted) toast.success("Vendor link accepted for delivery.");
      else toast.error("Vendor email failed. Check their address and retry.");
      refetch();
      refetchBids();
    },
    onError: e => toast.error(e.message),
  });

  if (!isAuthenticated) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <Wrench className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-gray-700 mb-2">Sign in required</h2>
            <p className="text-gray-500 mb-4">Please sign in to access Work Orders.</p>
            <Button onClick={() => navigate("/")}>Go Home</Button>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const open = workOrders?.filter(w => w.status === "open").length ?? 0;
  const dispatched = workOrders?.filter(w => w.status === "dispatched" || w.status === "vendor_confirmed" || w.status === "in_progress").length ?? 0;
  const resolved = workOrders?.filter(w => w.status === "resolved").length ?? 0;

  const eligible = (vendors ?? []).filter(v=>v.isActive && v.email);
  const newRecipients = eligible.filter(v=>!bids?.some(b=>b.vendorId===v.id && b.status!=="no_response"));
  const closed = ["resolved","cancelled"].includes(selectedOrder?.status);
  const acceptedBid = bids?.find(b => b.landlordApproved === 1);

  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
              <Wrench className="w-8 h-8 text-[#1B4332]" />
              Work Orders
            </h1>
            <p className="text-gray-500 mt-1">AI-powered maintenance dispatch and tracking</p>
          </div>
          <div className="flex items-center flex-wrap gap-3">
            {/* Round Robin Toggle */}
            {vendors && vendors.length > 1 && (
              <button
                disabled={!settings.data || setRoundRobinMutation.isPending}
                onClick={() => setRoundRobinMutation.mutate({ enabled: !roundRobin })}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition-all ${
                  roundRobin
                    ? "bg-purple-100 border-purple-300 text-purple-800"
                    : "bg-gray-100 border-gray-200 text-gray-600 hover:bg-gray-200"
                }`}
                title={roundRobin ? "Round Robin ON: vendors rotated one at a time" : "Round Robin OFF: all vendors notified at once"}
              >
                <RotateCcw className={`w-4 h-4 ${roundRobin ? "text-purple-600" : ""}`} />
                Round Robin {roundRobin ? "ON" : "OFF"}
              </button>
            )}
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button className="bg-[#1B4332] hover:bg-[#2D6A4F] text-white gap-2">
                <Plus className="w-4 h-4" /> New Work Order
              </Button>
            </DialogTrigger>
            <DialogContent style={{width:"min(36rem, calc(100vw - 2rem))",maxHeight:"90dvh"}} className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Bot className="w-5 h-5 text-[#1B4332]" />
                  Create Work Order
                </DialogTitle>
              </DialogHeader><FormMic scope="work" apply={(k,v)=>setForm(prev=>({...prev,[k]:v}))}/>
              <div className="space-y-4 mt-2">
                <p className="text-sm text-gray-500 bg-green-50 border border-green-200 rounded-lg p-3">
                  <Bot className="w-4 h-4 inline mr-1 text-[#1B4332]" />
                  Choose one vendor to send a quote request when you save. Leave the vendor blank to save without contacting anyone.
                </p>
                <div>
                  <Label>Issue Title *</Label>
                  <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="e.g. Leaking kitchen faucet" />
                </div>
                <div>
                  <Label>Description</Label>
                  <Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Describe the issue in detail..." rows={3} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Category</Label>
                    <Select value={form.category} onValueChange={v => setForm(f => ({ ...f, category: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c.replace("_", " ")}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Priority</Label>
                    <Select value={form.priority} onValueChange={v => setForm(f => ({ ...f, priority: v as any }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="low">Low</SelectItem>
                        <SelectItem value="medium">Medium</SelectItem>
                        <SelectItem value="high">High</SelectItem>
                        <SelectItem value="emergency">🚨 Emergency</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label>Property Address</Label>
                  <Input value={form.propertyAddress} onChange={e => setForm(f => ({ ...f, propertyAddress: e.target.value }))} placeholder="123 Main St, Charlotte, NC" />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label>Tenant Name</Label>
                    <Input value={form.tenantName} onChange={e => setForm(f => ({ ...f, tenantName: e.target.value }))} placeholder="John Doe" />
                  </div>
                  <div>
                    <Label>Tenant Email</Label>
                    <Input value={form.tenantEmail} onChange={e => setForm(f => ({ ...f, tenantEmail: e.target.value }))} placeholder="tenant@email.com" />
                  </div>
                  <div>
                    <Label>Tenant Phone</Label>
                    <Input value={form.tenantPhone} onChange={e => setForm(f => ({ ...f, tenantPhone: e.target.value }))} placeholder="(704) 555-0100" />
                  </div>
                </div>
                {vendors && vendors.length > 0 && (
                  <div>
                    <Label>Assign Single Vendor (optional)</Label>
                    <Select value={form.vendorId?.toString() ?? "none"} onValueChange={v => setForm(f => ({ ...f, vendorId: v !== "none" ? parseInt(v) : undefined }))}>
                      <SelectTrigger><SelectValue placeholder="Or use Dispatch to All below" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No vendor yet</SelectItem>
                        {eligible.map(v => (
                          <SelectItem key={v.id} value={v.id.toString()}>{v.name} — {v.trade ?? "General"}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <Button
                  className="w-full bg-[#1B4332] hover:bg-[#2D6A4F] text-white"
                  onClick={() => createMutation.mutate({ ...form, category: form.category as typeof CATEGORIES[number] })}
                  disabled={!form.title.trim() || createMutation.isPending}
                >
                  {createMutation.isPending ? "Creating & notifying..." : "Create Work Order"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          <Card className="border-yellow-200 bg-yellow-50">
            <CardContent className="pt-4 pb-4 flex items-center gap-3">
              <AlertTriangle className="w-8 h-8 text-yellow-600" />
              <div>
                <div className="text-2xl font-bold text-yellow-800">{open}</div>
                <div className="text-sm text-yellow-700">Open</div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-blue-200 bg-blue-50">
            <CardContent className="pt-4 pb-4 flex items-center gap-3">
              <Truck className="w-8 h-8 text-blue-600" />
              <div>
                <div className="text-2xl font-bold text-blue-800">{dispatched}</div>
                <div className="text-sm text-blue-700">In Progress</div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-green-200 bg-green-50">
            <CardContent className="pt-4 pb-4 flex items-center gap-3">
              <CheckCircle2 className="w-8 h-8 text-green-600" />
              <div>
                <div className="text-2xl font-bold text-green-800">{resolved}</div>
                <div className="text-sm text-green-700">Resolved</div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Work Orders List */}
        {!workOrders || workOrders.length === 0 ? (
          <Card className="text-center py-16">
            <CardContent>
              <Wrench className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-700 mb-2">No work orders yet</h3>
              <p className="text-gray-500 mb-4">Create your first work order and let AI handle dispatch.</p>
              <Button onClick={() => setCreateOpen(true)} className="bg-[#1B4332] hover:bg-[#2D6A4F] text-white">
                <Plus className="w-4 h-4 mr-2" /> Create Work Order
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {workOrders.map(order => (
              <Card key={order.id} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => { setSelectedOrder(order); setFoundVendors([]); setAiOutreach(""); }}>
                <CardContent className="py-4 px-5">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_COLORS[order.status ?? "open"]}`}>
                          {(order.status ?? "open").replace(/_/g, " ")}
                        </span>
                        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${PRIORITY_COLORS[order.priority ?? "medium"]}`}>
                          {order.priority}
                        </span>
                        <span className="text-xs text-gray-400 capitalize">{order.category?.replace("_", " ")}</span>
                      </div>
                      <h3 className="font-semibold text-gray-900 truncate">{order.title}</h3>
                      {order.propertyAddress && (
                        <p className="text-sm text-gray-500 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3" /> {order.propertyAddress}
                        </p>
                      )}
                      {order.aiSummary && (
                        <p className="text-xs text-[#1B4332] mt-1 flex items-start gap-1">
                          <Bot className="w-3 h-3 mt-0.5 flex-shrink-0" />
                          <span className="line-clamp-1">{order.aiSummary}</span>
                        </p>
                      )}
                      {order.vendorName && (
                        <p className="text-xs text-blue-600 mt-1 flex items-center gap-1">
                          <Truck className="w-3 h-3" /> Vendor · {order.vendorName}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 ml-4">
                      <span className="text-xs text-gray-400">
                        {new Date(order.createdAt).toLocaleDateString()}
                      </span>
                      <ChevronRight className="w-4 h-4 text-gray-400" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Work Order Detail Dialog */}
        {selectedOrder && (
          <Dialog open={!!selectedOrder} onOpenChange={() => { setSelectedOrder(null); setAiOutreach("");  }}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-[#1B4332]" />
                  {selectedOrder.title}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="flex gap-2 flex-wrap">
                  <span className={`text-xs font-medium px-2 py-1 rounded-full ${STATUS_COLORS[selectedOrder.status ?? "open"]}`}>
                    {(selectedOrder.status ?? "open").replace(/_/g, " ")}
                  </span>
                  <span className={`text-xs font-medium px-2 py-1 rounded-full ${PRIORITY_COLORS[selectedOrder.priority ?? "medium"]}`}>
                    {selectedOrder.priority} priority
                  </span>
                  {selectedOrder.category && (
                    <span className="text-xs font-medium px-2 py-1 rounded-full bg-gray-100 text-gray-700 capitalize">
                      {selectedOrder.category.replace(/_/g, " ")}
                    </span>
                  )}
                </div>

                {selectedOrder.aiSummary && (
                  <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                    <p className="text-sm font-medium text-[#1B4332] flex items-center gap-1 mb-1">
                      <Bot className="w-4 h-4" /> AI Summary
                    </p>
                    <p className="text-sm text-gray-700">{selectedOrder.aiSummary}</p>
                  </div>
                )}

                {selectedOrder.description && (
                  <div>
                    <p className="text-sm font-medium text-gray-700 mb-1">Description</p>
                    <p className="text-sm text-gray-600">{selectedOrder.description}</p>
                  </div>
                )}

                {/* Photos */}
                {selectedOrder.photos && (() => {
                  try {
                    const photos = JSON.parse(selectedOrder.photos) as string[];
                    if (photos.length > 0) return (
                      <div>
                        <p className="text-sm font-medium text-gray-700 mb-2">Photos</p>
                        <div className="flex gap-2 flex-wrap">
                          {photos.map((url, i) => (
                            <img key={i} src={url} alt={`Photo ${i+1}`} className="w-24 h-20 object-cover rounded-lg border border-gray-200" />
                          ))}
                        </div>
                      </div>
                    );
                  } catch { return null; }
                  return null;
                })()}

                <div className="grid grid-cols-2 gap-4">
                  {selectedOrder.propertyAddress && (
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Property</p>
                      <p className="text-sm font-medium flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-gray-400" /> {selectedOrder.propertyAddress}
                      </p>
                    </div>
                  )}
                  {selectedOrder.tenantName && (
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Tenant</p>
                      <p className="text-sm font-medium">{selectedOrder.tenantName}</p>
                      {selectedOrder.tenantPhone && (
                        <p className="text-xs text-gray-500 flex items-center gap-1">
                          <Phone className="w-3 h-3" /> {selectedOrder.tenantPhone}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {selectedOrder.vendorName && !bids?.length && (
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                    <p className="text-sm font-medium text-blue-800 mb-1 flex items-center gap-1">
                      <Truck className="w-4 h-4" /> Selected vendor
                    </p>
                    <p className="text-sm font-semibold">{selectedOrder.vendorName}</p>
                    {selectedOrder.vendorEmail && (
                      <p className="text-xs text-gray-600 flex items-center gap-1">
                        <Mail className="w-3 h-3" /> {selectedOrder.vendorEmail}
                      </p>
                    )}
                    {selectedOrder.vendorPhone && (
                      <p className="text-xs text-gray-600 flex items-center gap-1">
                        <Phone className="w-3 h-3" /> {selectedOrder.vendorPhone}
                      </p>
                    )}
                  </div>
                )}

                {/* ── Multi-bid Vendor Panel ────────────────────────────────── */}
                {bids && bids.length > 0 && (
                  <div>
                    <p className="text-sm font-semibold text-gray-800 mb-2 flex items-center gap-1">
                      <Users className="w-4 h-4 text-[#1B4332]" />
                      Vendor Bids ({bids.length})
                    </p>
                    <div className="space-y-2">
                      {bids.map(bid => (
                        <div key={bid.id} className={`border rounded-lg p-3 ${bid.landlordApproved ? "border-green-300 bg-green-50" : "border-gray-200 bg-white"}`}>
                          <div className="flex flex-col sm:flex-row gap-2 items-start justify-between">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1">
                                <span className="text-sm font-semibold">{bid.vendorName}</span>
                                <span className={`text-xs px-1.5 py-0.5 rounded-full ${BID_STATUS_COLORS[bid.status]}`}>
                                  {bid.status==="no_response" ? "Email unconfirmed" : bid.status}
                                </span>
                                {bid.landlordApproved === 1 && (
                                  <span className="text-xs px-1.5 py-0.5 rounded-full bg-green-100 text-green-800 font-semibold">✓ Approved</span>
                                )}
                              </div>
                              {bid.proposedDate && (
                                <p className="text-xs text-gray-600">
                                  📅 {bid.proposedDate}{bid.proposedTimeSlot ? ` · ${bid.proposedTimeSlot}` : ""}
                                </p>
                              )}
                              {bid.vendorQuoteCents != null && (
                                <p className="text-sm font-bold text-[#1B4332]">
                                  Quote: {formatDollars(bid.vendorQuoteCents)}
                                </p>
                              )}
                              {bid.vendorNotes && (
                                <p className="text-xs text-gray-500 mt-1 italic">"{bid.vendorNotes}"</p>
                              )}
                              {(() => {
                                try {
                                  const inspPhotos: string[] = bid.inspectionPhotos ? JSON.parse(bid.inspectionPhotos) : [];
                                  if (inspPhotos.length === 0 && !bid.inspectionNotes) return null;
                                  return (
                                    <div className="mt-2 rounded-md bg-blue-50 border border-blue-200 p-2">
                                      <p className="text-xs font-semibold text-blue-900 mb-1">Inspection report</p>
                                      {bid.inspectionNotes && <p className="text-xs text-blue-800 mb-1.5">{bid.inspectionNotes}</p>}
                                      {inspPhotos.length > 0 && (
                                        <div className="flex gap-1 flex-wrap">
                                          {inspPhotos.map((u: string) => (
                                            <a key={u} href={u} target="_blank" rel="noreferrer noopener">
                                              <img src={u} className="w-14 h-14 object-cover rounded" alt="" />
                                            </a>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  );
                                } catch { return null; }
                              })()}
                              {(() => {
                                try {
                                  const compPhotos: string[] = bid.completionPhotos ? JSON.parse(bid.completionPhotos) : [];
                                  if (compPhotos.length === 0 && !bid.invoiceUrl) return null;
                                  return (
                                    <div className="mt-2 rounded-md bg-emerald-50 border border-emerald-200 p-2">
                                      <p className="text-xs font-semibold text-emerald-900 mb-1">
                                        Completion report
                                        {bid.invoiceAmountCents != null && (
                                          <span className="ml-1.5 font-bold">· Invoice {formatDollars(bid.invoiceAmountCents)}</span>
                                        )}
                                      </p>
                                      {bid.invoiceUrl && (
                                        <a href={bid.invoiceUrl} target="_blank" rel="noreferrer noopener" className="text-xs text-emerald-800 underline block mb-1.5">
                                          View invoice →
                                        </a>
                                      )}
                                      {compPhotos.length > 0 && (
                                        <div className="flex gap-1 flex-wrap">
                                          {compPhotos.map((u: string) => (
                                            <a key={u} href={u} target="_blank" rel="noreferrer noopener">
                                              <img src={u} className="w-14 h-14 object-cover rounded" alt="" />
                                            </a>
                                          ))}
                                        </div>
                                      )}
                                      {bid.landlordApprovedCompletion === 1 && (
                                        <p className="text-xs font-semibold text-emerald-700 mt-1.5">✓ You approved this completion</p>
                                      )}
                                    </div>
                                  );
                                } catch { return null; }
                              })()}
                            </div>
                            <div className="flex gap-2 ml-3 shrink-0">
                              {!closed && !bid.completedAt && bid.status!=="declined" && bid.vendorEmail && (!acceptedBid || bid.landlordApproved===1) && (
                                <Button size="sm" variant="outline" disabled={resendMutation.isPending} onClick={()=>resendMutation.mutate({dispatchId:bid.id})}>
                                  Resend link
                                </Button>
                              )}
                              {!closed && bid.status === "accepted" && !bid.landlordApproved && (
                                <Button
                                  size="sm"
                                  className="bg-green-600 hover:bg-green-700 text-white gap-1 text-xs"
                                  onClick={() => approveVendorMutation.mutate({ dispatchId: bid.id })}
                                  disabled={approveVendorMutation.isPending}
                                >
                                  <ThumbsUp className="w-3 h-3" /> Approve
                                </Button>
                              )}
                              {bid.landlordApproved === 1 && !bid.completedAt && bid.paymentStatus !== "paid" && (
                                <span className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-1 rounded-full">
                                  {bid.inspectedAt ? "Awaiting completion" : "Awaiting inspection"}
                                </span>
                              )}
                              {!closed && bid.landlordApproved === 1 && bid.completedAt && !bid.landlordApprovedCompletion && bid.paymentStatus !== "paid" && (
                                <Button
                                  size="sm"
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1 text-xs"
                                  onClick={() => approveCompletionMutation.mutate({ dispatchId: bid.id })}
                                  disabled={approveCompletionMutation.isPending}
                                >
                                  <ThumbsUp className="w-3 h-3" /> Approve Completion
                                </Button>
                              )}
                              {bid.landlordApproved === 1 && bid.landlordApprovedCompletion === 1 && bid.paymentStatus !== "paid" && (
                                <p className="text-xs text-slate-700">Completion approved. Arrange payment directly with the contractor. Keycove has not sent funds.</p>
                              )}
                              {bid.paymentStatus === "paid" && (
                                <span className="text-xs font-semibold text-green-700 bg-green-100 px-2 py-1 rounded-full">✓ Paid</span>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ── Dispatch to All Vendors ───────────────────────────────── */}
                {newRecipients.length > 0 && !acceptedBid && bids && ["open","dispatched"].includes(selectedOrder.status) && (
                  <div className="border border-dashed border-[#1B4332] rounded-lg p-4 bg-green-50/50">
                    <p className="text-sm font-medium text-[#1B4332] mb-1 flex items-center gap-1">
                      <Send className="w-4 h-4" /> Dispatch to All Vendors
                    </p>
                    <p className="text-xs text-gray-500 mb-3">
                      Request quotes from {newRecipients.length} active vendor{newRecipients.length===1 ? "" : "s"} with email who have no confirmed request.
                      They'll each see the photos/details and respond with their available time slot and quote.
                    </p>
                    <Button
                      size="sm"
                      className="bg-[#1B4332] hover:bg-[#2D6A4F] text-white gap-1"
                      onClick={() => dispatchAllMutation.mutate({ workOrderId: selectedOrder.id })}
                      disabled={dispatchAllMutation.isPending}
                    >
                      <Send className="w-3 h-3" />
                      {dispatchAllMutation.isPending ? "Dispatching..." : `Dispatch to All ${newRecipients.length} Vendor${newRecipients.length === 1 ? "" : "s"}`}
                    </Button>
                  </div>
                )}

                {/* Update Status */}
                <div>
                  <Label className="text-sm font-medium text-gray-700">Update Status</Label>
                  <div className="flex gap-2 mt-1 flex-wrap">
                    {(["open", "in_progress", "resolved", "cancelled"] as const).map(s => (
                      <Button
                        key={s}
                        size="sm"
                        variant={selectedOrder.status === s ? "default" : "outline"}
                        className={selectedOrder.status === s ? "bg-[#1B4332] text-white text-xs" : "text-xs"}
                        disabled={updateMutation.isPending || selectedOrder.status===s}
                        onClick={() => updateMutation.mutate({id:selectedOrder.id,status:s})}
                      >
                        {s.replace(/_/g, " ")}
                      </Button>
                    ))}
                  </div>
                </div>

                {/* Find Vendor with Google Places + AI when no vendor is on file */}
                {!closed && !selectedOrder.vendorName && (!bids || bids.length === 0) && (
                  <div className="border border-dashed border-gray-300 rounded-lg p-4">
                    <p className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-1">
                      <Search className="w-4 h-4 text-[#1B4332]" /> Find local contractor — Google search + AI outreach
                    </p>
                    <div className="grid grid-cols-3 gap-2 mb-3">
                      <Input placeholder="Trade (e.g. plumber)" value={findVendorData.trade} onChange={e => setFindVendorData(d => ({ ...d, trade: e.target.value }))} />
                      <Input placeholder="City" value={findVendorData.city} onChange={e => setFindVendorData(d => ({ ...d, city: e.target.value }))} />
                      <Input placeholder="State (e.g. TX)" value={findVendorData.state} onChange={e => setFindVendorData(d => ({ ...d, state: e.target.value }))} />
                    </div>
                    <Button
                      size="sm"
                      className="bg-[#1B4332] hover:bg-[#2D6A4F] text-white gap-1"
                      onClick={() => { setFoundVendors([]); setAiOutreach(""); findVendorMutation.mutate({ workOrderId: selectedOrder.id, ...findVendorData }); }}
                      disabled={!findVendorData.trade || !findVendorData.city || !findVendorData.state || findVendorMutation.isPending}
                    >
                      <Bot className="w-3 h-3" />
                      {findVendorMutation.isPending ? "Searching Google + drafting email..." : "Find Contractor Near Me"}
                    </Button>

                    {/* Google Places results */}
                    {foundVendors.length > 0 && (
                      <div className="mt-3 space-y-2">
                        <p className="text-xs font-semibold text-gray-700">Local contractors</p>
                        {foundVendors.map((v, i) => (
                          <div key={i} className="bg-white border border-gray-200 rounded-lg p-3 flex items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold text-gray-900 truncate">{v.name}</p>
                              <p className="text-xs text-gray-500 truncate">{v.address}</p>
                              {v.rating && <p className="text-xs text-amber-600">⭐ {v.rating}</p>}
                            </div>
                            <div className="flex flex-col gap-1 items-end shrink-0">
                              {v.phone && (
                                <a href={`tel:${v.phone}`} className="text-xs font-mono bg-green-50 text-green-700 px-2 py-0.5 rounded border border-green-200 hover:bg-green-100">
                                  {v.phone}
                                </a>
                              )}
                              {v.website && (
                                <a href={v.website} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline">website</a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* AI outreach email */}
                    {aiOutreach && (
                      <div className="mt-3 bg-gray-50 border rounded-lg p-3">
                        <p className="text-xs font-medium text-gray-600 mb-1">Outreach draft</p>
                        <pre className="text-xs text-gray-700 whitespace-pre-wrap font-sans">{aiOutreach}</pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </DashboardLayout>
  );
}
