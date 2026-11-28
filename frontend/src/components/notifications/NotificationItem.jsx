import { Link } from "react-router-dom";
import {
  ShoppingBag,
  Sparkles,
  Heart,
  Palette,
  Bell,
  Check,
  Trash2,
  ArrowUpRight,
  MessageCircle,
  MessageSquareWarning,
  Star,
} from "lucide-react";

const notificationIcons = {
  order: ShoppingBag,
  order_created: ShoppingBag,
  order_status: ShoppingBag,
  production_update: Sparkles,
  payment_completed: Check,
  payment_failed: Bell,
  order_completed: Check,
  quotation: Sparkles,
  quotation_accepted: Check,
  quotation_rejected: Sparkles,
  requirement: Sparkles,
  custom: Sparkles,
  design: Palette,
  design_uploaded: Palette,
  design_approved: Check,
  design_rejected: Palette,
  production: Sparkles,
  delivery: ShoppingBag,
  delivered: Check,
  craft: Palette,
  wishlist: Heart,
  review: Star,
  complaint_update: MessageSquareWarning,
  message: MessageCircle,
  general: Bell,
  system: Bell,
};

const notificationLabels = {
  order: "Order",
  order_created: "New Order",
  order_status: "Order Status",
  production_update: "Production Update",
  payment_completed: "Payment Confirmed",
  payment_failed: "Payment Issue",
  order_completed: "Completed",
  quotation: "Quotation",
  quotation_accepted: "Quote Accepted",
  quotation_rejected: "Quote Rejected",
  requirement: "Requirement",
  custom: "Custom",
  design: "Design",
  design_uploaded: "Design Upload",
  design_approved: "Design Approved",
  design_rejected: "Revision Requested",
  production: "Production",
  delivery: "Delivery",
  delivered: "Delivered",
  craft: "Craft",
  wishlist: "Wishlist",
  review: "Review",
  complaint_update: "Support",
  message: "Message",
  general: "Account",
  system: "Update",
};

export default function NotificationItem({
  notification,
  onRead,
  onDelete,
  compact = false,
  index = 0,
}) {
  const Icon =
    notificationIcons[notification.type] || Bell;

  const label =
    notificationLabels[notification.type] ||
    "Update";

  return (
    <article
      className={`
        group relative overflow-hidden
        border border-border
        bg-card
        transition-all duration-500
        hover:border-border-dark
        hover:-translate-y-0.5
        hover:shadow-[0_18px_45px_rgba(33,30,27,0.07)]
        animate-notification-in
        ${compact
          ? "rounded-xl p-3"
          : "rounded-2xl sm:rounded-3xl p-4 sm:p-6"
        }
        ${!notification.read
          ? "ring-1 ring-amber/10"
          : ""
        }
      `}
      style={{
        animationDelay: `${index * 70}ms`,
      }}
    >

      {/* TOP ACCENT */}

      {!notification.read && (
        <span className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-amber to-transparent opacity-80" />
      )}

      <div className="flex gap-4">

        {/* ICON */}

        <div
          className={`
            shrink-0
            flex items-center justify-center
            rounded-2xl
            transition-transform duration-500
            group-hover:scale-105
            ${compact
              ? "w-10 h-10"
              : "w-12 h-12 sm:w-14 sm:h-14"
            }
            ${notification.read
              ? "bg-cream text-ink-soft"
              : "bg-amber-light/20 text-amber-dark"
            }
          `}
        >
          <Icon
            size={compact ? 17 : 20}
            strokeWidth={1.7}
          />
        </div>

        {/* CONTENT */}

        <div className="flex-1 min-w-0">

          {/* META */}

          <div className="flex items-center gap-2 mb-1.5">

            <span className="text-[9px] uppercase tracking-[0.18em] font-semibold text-forest">
              {label}
            </span>

            <span className="w-1 h-1 rounded-full bg-border-dark" />

            <span className="text-[10px] text-ink-muted">
              {notification.time}
            </span>

          </div>

          {/* TITLE */}

          <div className="flex items-start justify-between gap-4">

            {notification.link ? (
              <Link
                to={notification.link}
                onClick={() => {
                  if (!notification.read) onRead(notification.id);
                }}
                className={`leading-snug text-ink hover:text-amber-dark transition ${
                  compact ? "text-sm font-semibold" : "text-base sm:text-lg font-semibold"
                }`}
              >
                {notification.title}
              </Link>
            ) : (
              <h3
                className={`
                  leading-snug
                  text-ink
                  ${compact
                    ? "text-sm font-semibold"
                    : "text-base sm:text-lg font-semibold"
                  }
                `}
              >
                {notification.title}
              </h3>
            )}

            {!compact && notification.link && (
              <Link
                to={notification.link}
                onClick={() => {
                  if (!notification.read) onRead(notification.id);
                }}
                title="Open related page"
                className="shrink-0 text-ink-muted hover:text-amber-dark transition"
              >
                <ArrowUpRight size={16} />
              </Link>
            )}

          </div>

          {/* MESSAGE */}

          <p
            className={`
              text-ink-soft
              leading-relaxed
              ${compact
                ? "text-xs mt-1 line-clamp-2"
                : "text-sm mt-2 max-w-2xl"
              }
            `}
          >
            {notification.message}
          </p>

          {/* ACTIONS */}

          <div
            className={`
              flex items-center gap-4
              ${compact ? "mt-2" : "mt-4"}
            `}
          >

            {!notification.read && (
              <button
                type="button"
                onClick={() =>
                  onRead(notification.id)
                }
                className="
                  inline-flex
                  items-center
                  gap-1.5
                  text-[10px]
                  uppercase
                  tracking-[0.12em]
                  font-semibold
                  text-amber-dark
                  hover:text-amber
                  transition-colors
                "
              >
                <Check size={12} />
                Mark read
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                onDelete(notification.id)
              }
              className="
                inline-flex
                items-center
                gap-1.5
                text-[10px]
                uppercase
                tracking-[0.12em]
                font-semibold
                text-ink-muted
                hover:text-rose
                transition-colors
              "
            >
              <Trash2 size={12} />
              Delete
            </button>

          </div>

        </div>

        {/* UNREAD DOT */}

        {!notification.read && (
          <span
            className="
              absolute
              right-4
              top-5
              w-2
              h-2
              rounded-full
              bg-amber
              animate-pulse
            "
          />
        )}

      </div>
    </article>
  );
}