import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Sparkles,
  Filter,
  Search,
  ArrowRight,
  Clock,
  Plus,
  Loader2,
  AlertCircle,
} from "lucide-react";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { useChat } from "../context/ChatContext";

import { useRequirementQuotation } from "../context/RequirementQuotationContext";
import {
  RequirementForm,
  RequirementCard,
  QuotationComparison,
  QuotationDetailModal,
  RequirementDetailModal,
  RequirementStepper,
} from "../components/requirements";

export default function Requirements() {
  const navigate = useNavigate();
  const { startOrOpenConversation } = useChat();

  const {
    requirements,
    quotations,
    loading,
    error,
    addRequirement,
    acceptQuotation,
    declineQuotation,
    getQuotationsByRequirementId,
  } = useRequirementQuotation();

  const [activeStep, setActiveStep] = useState("active-requirements");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRequirementId, setSelectedRequirementId] = useState("");
  const [inspectedRequirement, setInspectedRequirement] = useState(null);
  const [inspectedQuotation, setInspectedQuotation] = useState(null);
  const [toastMessage, setToastMessage] = useState("");
  const [actionError, setActionError] = useState("");

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 4500);
  };

  const selectedRequirementForCompare = useMemo(() => {
    if (selectedRequirementId) {
      return (
        requirements.find((r) => String(r.id) === String(selectedRequirementId)) ||
        requirements[0] ||
        null
      );
    }
    return requirements[0] || null;
  }, [requirements, selectedRequirementId]);

  const filteredRequirements = useMemo(() => {
    return requirements.filter((req) => {
      const matchCat =
        categoryFilter === "All" || req.category === categoryFilter;
      const matchSearch =
        searchQuery.trim() === "" ||
        req.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        req.deliveryLocation?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        req.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [requirements, categoryFilter, searchQuery]);

  const handleRequirementSubmit = async (newReqData) => {
    setActionError("");
    const created = await addRequirement(newReqData);
    showToast(`Requirement "${created.title}" published!`);
    setSelectedRequirementId(created.id);
    setActiveStep("active-requirements");
  };

  const handleAcceptQuotation = async (quotationId) => {
    setActionError("");
    try {
      await acceptQuotation(quotationId);
      showToast("Quotation accepted! Your order has been created in Orders.");
    } catch (err) {
      setActionError(
        err?.response?.data?.error || "Failed to accept quotation."
      );
    }
  };

  const handleDeclineQuotation = async (quotationId) => {
    setActionError("");
    try {
      await declineQuotation(quotationId);
      showToast("Quotation declined.");
    } catch (err) {
      setActionError(
        err?.response?.data?.error || "Failed to decline quotation."
      );
    }
  };

  const handleInitiateChat = async (req, quote = null) => {
    if (!req || !quote?.creator?.userId) return;
    try {
      await startOrOpenConversation({
        creatorId: quote.creator.userId,
        requirementId: req.backendId || req.id,
      });
      navigate("/chat");
    } catch (err) {
      setActionError("Could not start chat with creator.");
    }
  };

  const categoriesList = [
    "All",
    "Resin Art",
    "Woodwork",
    "Pottery & Ceramics",
    "Jewelry",
    "Textiles & Fiber Art",
    "Wall Art & Prints",
    "Home Decor",
  ];

  return (
    <div className="min-h-screen bg-cream font-body text-ink flex flex-col">
      <Navbar />

      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 max-w-md bg-ink text-cream p-4 rounded-2xl shadow-2xl border border-amber/30 flex items-start gap-3">
          <div className="w-8 h-8 rounded-xl bg-amber/20 flex items-center justify-center text-amber shrink-0 mt-0.5">
            <Sparkles size={16} />
          </div>
          <div className="flex-1">
            <p className="text-xs font-bold text-amber tracking-wide uppercase">
              CraftConnect
            </p>
            <p className="text-xs text-cream/90 mt-0.5 leading-relaxed">
              {toastMessage}
            </p>
          </div>
        </div>
      )}

      <main className="flex-1 pb-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8">
          <RequirementStepper
            activeStep={activeStep}
            onStepChange={setActiveStep}
            requirementsCount={requirements.length}
            quotationsCount={quotations.length}
            selectedRequirementId={selectedRequirementForCompare?.id}
            selectedRequirementTitle={selectedRequirementForCompare?.title}
          />

          {(error || actionError) && (
            <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{actionError || error}</span>
            </div>
          )}

          {activeStep === "create-requirement" && (
            <div className="max-w-4xl mx-auto space-y-6">
              <RequirementForm
                onSubmitSuccess={handleRequirementSubmit}
                onCancel={() => setActiveStep("active-requirements")}
              />
            </div>
          )}

          {activeStep === "active-requirements" && (
            <div className="space-y-6">
              <div className="bg-white border border-border rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-ink-soft mr-2 flex items-center gap-1">
                    <Filter size={13} /> Category:
                  </span>
                  {categoriesList.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                        categoryFilter === cat
                          ? "bg-ink text-cream shadow-2xs font-semibold"
                          : "bg-cream text-ink-soft hover:text-ink hover:bg-cream-dark"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative min-w-[200px]">
                    <Search
                      size={14}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search your requirements..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-cream/40 text-xs text-ink focus:border-amber focus:ring-2 focus:ring-amber/15 outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveStep("create-requirement")}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-ink text-cream hover:bg-amber-dark text-xs font-semibold transition-colors shrink-0 shadow-2xs"
                  >
                    <Plus size={13} />
                    New Requirement
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="bg-white border border-border rounded-3xl p-12 text-center">
                  <Loader2 size={28} className="animate-spin mx-auto text-amber-dark mb-3" />
                  <p className="text-xs text-ink-soft">Loading your requirements...</p>
                </div>
              ) : filteredRequirements.length === 0 ? (
                <div className="bg-white border border-border rounded-3xl p-12 text-center shadow-xs">
                  <Clock size={36} className="text-amber-dark mx-auto mb-3" />
                  <h3 className="font-display text-xl font-semibold text-ink">
                    No requirements submitted yet
                  </h3>
                  <p className="text-xs text-ink-soft mt-1">
                    Submit a custom craft requirement to receive quotations from creators.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveStep("create-requirement")}
                    className="mt-4 px-5 py-2.5 rounded-full bg-ink text-cream text-xs font-semibold hover:bg-amber-dark transition-colors"
                  >
                    + Create Requirement
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredRequirements.map((req) => {
                    const reqQuotes = getQuotationsByRequirementId(req.id);
                    return (
                      <RequirementCard
                        key={req.id}
                        requirement={req}
                        quotations={reqQuotes}
                        viewRole="customer"
                        onViewRequirement={(r) => setInspectedRequirement(r)}
                        onCompareQuotations={(r) => {
                          setSelectedRequirementId(r.id);
                          setActiveStep("quotation-comparison");
                        }}
                      />
                    );
                  })}
                </div>
              )}

              {requirements.length > 0 && (
                <div className="mt-8 p-5 bg-white border border-border rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
                  <div>
                    <h4 className="text-xs font-bold text-ink uppercase tracking-wider">
                      Review Creator Quotations
                    </h4>
                    <p className="text-xs text-ink-soft mt-0.5">
                      Compare incoming proposals and accept or decline quotations.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveStep("quotation-comparison")}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-ink text-cream hover:bg-amber-dark text-xs font-semibold transition-all shadow-2xs shrink-0"
                  >
                    Compare Quotations
                    <ArrowRight size={13} />
                  </button>
                </div>
              )}
            </div>
          )}

          {activeStep === "quotation-comparison" && (
            <div className="space-y-6">
              {requirements.length === 0 ? (
                <div className="bg-white border border-border rounded-3xl p-12 text-center">
                  <p className="text-sm text-ink-soft">
                    Create a requirement first to receive and compare quotations.
                  </p>
                </div>
              ) : (
                <>
                  <div className="bg-white border border-border rounded-2xl p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-ink-soft">
                        Select Requirement:
                      </span>
                      <select
                        value={selectedRequirementForCompare?.id || ""}
                        onChange={(e) => setSelectedRequirementId(e.target.value)}
                        className="px-3 py-1.5 rounded-xl border border-border bg-cream/40 text-xs font-bold text-ink outline-none cursor-pointer max-w-xs sm:max-w-md truncate"
                      >
                        {requirements.map((req) => (
                          <option key={req.id} value={req.id}>
                            {req.title} ({getQuotationsByRequirementId(req.id).length} Quotes)
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <QuotationComparison
                    requirement={selectedRequirementForCompare}
                    quotations={getQuotationsByRequirementId(
                      selectedRequirementForCompare?.id
                    )}
                    onSelectQuotation={handleAcceptQuotation}
                    onDeclineQuotation={handleDeclineQuotation}
                    onViewQuotation={(q) => setInspectedQuotation(q)}
                    onChatCreator={(q) =>
                      handleInitiateChat(selectedRequirementForCompare, q)
                    }
                    onClose={() => setActiveStep("active-requirements")}
                  />
                </>
              )}

              <div className="mt-8 p-5 bg-white border border-border rounded-2xl flex items-center justify-between gap-4 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setActiveStep("active-requirements")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border bg-white text-xs font-semibold text-ink-soft hover:text-ink hover:bg-cream"
                >
                  <ArrowLeft size={13} />
                  Back to Requirements
                </button>

                <button
                  type="button"
                  onClick={() => setActiveStep("create-requirement")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ink text-cream hover:bg-amber-dark text-xs font-semibold transition-all shadow-2xs"
                >
                  + New Requirement
                  <ArrowRight size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {inspectedRequirement && (
        <RequirementDetailModal
          requirement={inspectedRequirement}
          quotations={getQuotationsByRequirementId(inspectedRequirement.id)}
          viewRole="customer"
          onClose={() => setInspectedRequirement(null)}
          onCompareQuotations={(r) => {
            setInspectedRequirement(null);
            setSelectedRequirementId(r.id);
            setActiveStep("quotation-comparison");
          }}
        />
      )}

      {inspectedQuotation && (
        <QuotationDetailModal
          quotation={inspectedQuotation}
          requirement={requirements.find(
            (r) => r.id === inspectedQuotation.requirementId
          )}
          onClose={() => setInspectedQuotation(null)}
          onSelect={(q) => {
            handleAcceptQuotation(q.id);
            setInspectedQuotation(null);
          }}
          onDecline={(q) => {
            handleDeclineQuotation(q.id);
            setInspectedQuotation(null);
          }}
        />
      )}

      <Footer />
    </div>
  );
}
