from collections import defaultdict
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsVerifiedUser
from accounts.services import determine_user_role
from marketplace.models import CartItem, Product
from notifications.services import create_notification

from .models import Order, OrderItem, OrderStatusHistory, ProductionUpdate
from .serializers import OrderItemSerializer, OrderSerializer, ProductionUpdateSerializer

User = get_user_model()


def is_admin_user(user):
    return (
        user.is_staff
        or user.is_superuser
        or determine_user_role(user) == "admin"
    )


class OrderListCreateView(generics.ListCreateAPIView):
    serializer_class = OrderSerializer
    permission_classes = [IsVerifiedUser]

    def get_queryset(self):
        user = self.request.user
        role = determine_user_role(user)
        status_param = self.request.query_params.get("status")

        if is_admin_user(user):
            qs = Order.objects.all()
        elif role == "creator":
            qs = Order.objects.filter(creator=user)
        else:
            qs = Order.objects.filter(customer=user)

        if status_param and status_param != "All":
            qs = qs.filter(status__iexact=status_param)

        return qs.select_related(
            "customer", "creator", "quotation", "requirement"
        ).prefetch_related("items", "status_history", "production_updates")

    def create(self, request, *args, **kwargs):
        user = request.user
        items_data = request.data.get("items") or []
        from_cart = bool(request.data.get("from_cart"))

        if from_cart and not items_data:
            cart_items = CartItem.objects.filter(user=user).select_related("product")
            items_data = [
                {"product_id": ci.product_id, "quantity": ci.quantity}
                for ci in cart_items
            ]

        # Marketplace product checkout (supports multi-creator carts with backend validation)
        has_product_refs = isinstance(items_data, list) and any(
            isinstance(it, dict) and (it.get("product_id") or it.get("product") or it.get("craftId"))
            for it in items_data
        )

        if has_product_refs:
            if not items_data:
                return Response(
                    {"error": "Your cart is empty."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            shipping_name = (request.data.get("shipping_name") or user.first_name or user.username).strip()
            shipping_phone = (request.data.get("shipping_phone") or "").strip()
            shipping_address = (request.data.get("shipping_address") or "").strip()
            shipping_city = (request.data.get("shipping_city") or "").strip()
            shipping_state = (request.data.get("shipping_state") or "").strip()
            shipping_pincode = (request.data.get("shipping_pincode") or "").strip()
            payment_method = (request.data.get("payment_method") or "razorpay").strip()
            payment_status = (
                "Cash on Delivery" if payment_method.lower() == "cod" else "Pending"
            )

            created_orders = []
            with transaction.atomic():
                grouped_by_creator = defaultdict(list)
                for raw_item in items_data:
                    prod_id = raw_item.get("product_id") or raw_item.get("product") or raw_item.get("craftId")
                    qty = int(raw_item.get("quantity") or 1)
                    if qty < 1:
                        return Response(
                            {"error": "Item quantity must be at least 1."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )

                    product = (
                        Product.objects.select_for_update()
                        .select_related("creator", "creator__user")
                        .filter(id=prod_id)
                        .first()
                    )
                    if not product or not product.is_active:
                        return Response(
                            {"error": "One or more products are no longer available for purchase."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    if product.creator.user_id == user.id:
                        return Response(
                            {"error": f"You cannot purchase your own product '{product.name}'."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    if product.stock < qty:
                        return Response(
                            {"error": f"Insufficient stock for '{product.name}'. Available: {product.stock}."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )

                    grouped_by_creator[product.creator.user].append((product, qty))

                overall_subtotal = sum(
                    p.price * q
                    for entries in grouped_by_creator.values()
                    for p, q in entries
                )
                free_delivery = overall_subtotal >= Decimal("999.00")

                for idx, (creator_user, entries) in enumerate(grouped_by_creator.items()):
                    subtotal = sum(p.price * q for p, q in entries)
                    delivery_fee = Decimal("0.00") if free_delivery or idx > 0 else Decimal("79.00")
                    total_amount = subtotal + delivery_fee

                    order = Order.objects.create(
                        customer=user,
                        creator=creator_user,
                        total_amount=total_amount,
                        delivery_fee=delivery_fee,
                        payment_status=payment_status,
                        status="pending",
                        shipping_name=shipping_name,
                        shipping_phone=shipping_phone,
                        shipping_address=shipping_address,
                        shipping_city=shipping_city,
                        shipping_state=shipping_state,
                        shipping_pincode=shipping_pincode,
                    )

                    for product, qty in entries:
                        OrderItem.objects.create(
                            order=order,
                            product=product,
                            title=product.name,
                            description=product.description or "",
                            quantity=qty,
                            price=product.price,
                            image_url=product.image or "",
                        )
                        product.stock -= qty
                        product.save(update_fields=["stock", "updated_at"])

                    OrderStatusHistory.objects.create(
                        order=order,
                        from_status="None",
                        to_status="pending",
                        changed_by=user,
                        notes="Order placed via checkout",
                    )

                    create_notification(
                        recipient=creator_user,
                        notification_type="order_created",
                        title="New Order Received",
                        message=f"Order {order.order_number} placed by {shipping_name} (₹{order.total_amount}).",
                        link="/creator/orders",
                        related_order_id=order.id,
                    )
                    create_notification(
                        recipient=user,
                        notification_type="order_created",
                        title="Order Confirmed",
                        message=f"Your order {order.order_number} has been placed successfully.",
                        link=f"/orders/{order.id}",
                        related_order_id=order.id,
                    )
                    created_orders.append(order)

                if request.data.get("clear_cart", True):
                    CartItem.objects.filter(user=user).delete()

            serialized_orders = OrderSerializer(created_orders, many=True).data
            first = serialized_orders[0]
            return Response(
                {**first, "orders": serialized_orders},
                status=status.HTTP_201_CREATED,
            )

        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        user = self.request.user
        creator_id = self.request.data.get("creator_id") or self.request.data.get("creator")
        quotation_id = self.request.data.get("quotation_id") or self.request.data.get("quotation")

        creator = None
        if creator_id:
            creator = User.objects.filter(id=creator_id).first()

        if not creator and quotation_id:
            from quotations.models import Quotation

            quote = Quotation.objects.filter(id=quotation_id).first()
            if quote:
                creator = quote.creator

        if not creator:
            raise ValidationError({"error": "A valid creator is required to create an order."})

        total_amount = self.request.data.get("total_amount") or self.request.data.get("total") or 0.00
        delivery_fee = self.request.data.get("delivery_fee") or 0.00
        initial_status = self.request.data.get("status") or "pending"

        order = serializer.save(
            customer=user,
            creator=creator,
            total_amount=total_amount,
            delivery_fee=delivery_fee,
            status=initial_status,
        )

        items_data = self.request.data.get("items", [])
        if isinstance(items_data, list):
            for item in items_data:
                OrderItem.objects.create(
                    order=order,
                    title=item.get("name") or item.get("title") or "Handmade Craft",
                    description=item.get("description", ""),
                    quantity=item.get("quantity", 1),
                    price=item.get("price", total_amount),
                    image_url=item.get("image") or item.get("image_url") or "",
                )

        OrderStatusHistory.objects.create(
            order=order,
            from_status="None",
            to_status=order.status,
            changed_by=user,
            notes="Order created",
        )

        create_notification(
            recipient=creator,
            notification_type="order_created",
            title="New Order Placed",
            message=f"Order {order.order_number} has been created for you by {user.username}.",
            link="/creator/orders",
        )
        create_notification(
            recipient=user,
            notification_type="order_created",
            title="Order Confirmed",
            message=f"Your order {order.order_number} has been placed successfully.",
            link=f"/orders/{order.id}",
        )


class OrderDetailView(generics.RetrieveAPIView):
    serializer_class = OrderSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        pk = self.kwargs.get('pk')
        user = self.request.user
        try:
            if str(pk).isdigit():
                order = Order.objects.get(id=pk)
            else:
                order = Order.objects.get(order_number=pk)
        except Order.DoesNotExist:
            raise ValidationError({"error": "Order not found."})

        if not (is_admin_user(user) or order.customer == user or order.creator == user):
            raise PermissionDenied("You do not have permission to view this order.")

        return order


class OrderStatusUpdateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, pk):
        user = request.user
        try:
            order = Order.objects.get(pk=pk) if str(pk).isdigit() else Order.objects.get(order_number=pk)
        except Order.DoesNotExist:
            return Response({"error": "Order not found."}, status=status.HTTP_404_NOT_FOUND)

        is_admin = is_admin_user(user)
        is_creator = (order.creator == user)
        is_customer = (order.customer == user)

        if not (is_admin or is_creator or is_customer):
            return Response({"error": "Not authorized to update this order."}, status=status.HTTP_403_FORBIDDEN)

        new_status = request.data.get('status')
        notes = request.data.get('notes', '')
        tracking_number = request.data.get('tracking_number')
        courier_name = request.data.get('courier_name')
        production_notes = request.data.get('production_notes')

        if not new_status:
            return Response({"error": "New status is required."}, status=status.HTTP_400_BAD_REQUEST)

        new_status = new_status.lower()

        # Enforce transition rules unless super admin
        if not is_admin and not order.can_transition_to(new_status):
            return Response({
                "error": f"Invalid transition from '{order.status}' to '{new_status}'. Allowed transitions: {Order.get_valid_transitions().get(order.status, [])}"
            }, status=status.HTTP_400_BAD_REQUEST)

        # Role-based permitted statuses
        if not is_admin:
            if is_creator and new_status in ['cancelled'] and order.status not in ['pending', 'design']:
                return Response({"error": "Creator cannot cancel order once production has begun."}, status=status.HTTP_400_BAD_REQUEST)
            if is_customer and new_status not in ['delivered', 'cancelled']:
                return Response({"error": "Customers can only confirm delivery or cancel eligible orders."}, status=status.HTTP_403_FORBIDDEN)

        old_status = order.status
        order.status = new_status

        if tracking_number:
            order.tracking_number = tracking_number
        if courier_name:
            order.courier_name = courier_name
        if production_notes:
            order.production_notes = production_notes

        if new_status == 'delivered':
            order.completed_at = timezone.now()

        order.save()

        # Log history
        OrderStatusHistory.objects.create(
            order=order,
            from_status=old_status,
            to_status=new_status,
            changed_by=user,
            notes=notes or f"Status changed to {new_status}"
        )

        # Notify relevant party
        target_user = order.customer if user == order.creator else order.creator
        create_notification(
            recipient=target_user,
            notification_type='order_status',
            title=f"Order Status: {new_status.replace('_', ' ').title()}",
            message=f"Order {order.order_number} has been updated to {new_status.replace('_', ' ').title()}.",
            link=f"/orders/{order.id}",
            related_order_id=order.id,
        )

        return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)


class OrderDesignUploadView(APIView):
    """Creator uploads custom design preview / proof for customer review."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        user = request.user
        try:
            order = Order.objects.get(pk=pk) if str(pk).isdigit() else Order.objects.get(order_number=pk)
        except Order.DoesNotExist:
            return Response({"error": "Order not found."}, status=status.HTTP_404_NOT_FOUND)

        if not (is_admin_user(user) or order.creator == user):
            return Response({"error": "Only the assigned creator can upload designs."}, status=status.HTTP_403_FORBIDDEN)

        if order.status in ['delivered', 'cancelled']:
            return Response({"error": "Cannot upload design for completed or cancelled orders."}, status=status.HTTP_400_BAD_REQUEST)

        design_file_url = request.data.get('design_file_url') or request.data.get('design_url') or request.data.get('image')
        design_notes = request.data.get('design_notes', '')

        if not design_file_url:
            return Response({"error": "Design file URL is required."}, status=status.HTTP_400_BAD_REQUEST)

        old_status = order.status
        order.design_file_url = design_file_url
        order.design_notes = design_notes
        order.design_uploaded_at = timezone.now()
        order.design_status = 'submitted'
        order.status = 'design_review'
        order.save()

        OrderStatusHistory.objects.create(
            order=order,
            from_status=old_status,
            to_status='design_review',
            changed_by=user,
            notes=f"Design uploaded: {design_notes}"
        )

        # Notify customer
        create_notification(
            recipient=order.customer,
            notification_type='design_uploaded',
            title='New Design Uploaded for Review',
            message=f"The creator has uploaded a design mockup for Order {order.order_number}. Please review and approve.",
            link=f"/orders/{order.id}"
        )

        return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)


class OrderDesignReviewView(APIView):
    """Customer approves design or requests changes."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        user = request.user
        try:
            order = Order.objects.get(pk=pk) if str(pk).isdigit() else Order.objects.get(order_number=pk)
        except Order.DoesNotExist:
            return Response({"error": "Order not found."}, status=status.HTTP_404_NOT_FOUND)

        if not (is_admin_user(user) or order.customer == user):
            return Response({"error": "Only the customer can review this design."}, status=status.HTTP_403_FORBIDDEN)

        action = request.data.get('action') # 'approve' or 'revision'
        feedback = request.data.get('feedback', '')

        if action not in ['approve', 'revision']:
            return Response({"error": "Action must be 'approve' or 'revision'."}, status=status.HTTP_400_BAD_REQUEST)

        old_status = order.status
        order.customer_design_feedback = feedback

        if action == 'approve':
            order.design_status = 'approved'
            order.status = 'production'
            note = f"Design approved by customer. Feedback: {feedback}"
            notif_type = 'design_approved'
            notif_title = 'Design Approved by Customer'
            notif_msg = f"Customer has approved the design for Order {order.order_number}! You may now proceed to production."
        else:
            order.design_status = 'revision_requested'
            order.status = 'design'
            note = f"Revision requested by customer: {feedback}"
            notif_type = 'design_rejected'
            notif_title = 'Design Revision Requested'
            notif_msg = f"Customer requested changes on Order {order.order_number}: {feedback}"

        order.save()

        OrderStatusHistory.objects.create(
            order=order,
            from_status=old_status,
            to_status=order.status,
            changed_by=user,
            notes=note
        )

        create_notification(
            recipient=order.creator,
            notification_type=notif_type,
            title=notif_title,
            message=notif_msg,
            link=f"/creator/orders"
        )

        return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)


class OrderCancelView(APIView):
    """Customer or Creator cancels an eligible order."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        user = request.user
        try:
            order = Order.objects.get(pk=pk) if str(pk).isdigit() else Order.objects.get(order_number=pk)
        except Order.DoesNotExist:
            return Response({"error": "Order not found."}, status=status.HTTP_404_NOT_FOUND)

        is_admin = is_admin_user(user)
        if not (is_admin or order.customer == user or order.creator == user):
            return Response({"error": "Not authorized to cancel this order."}, status=status.HTTP_403_FORBIDDEN)

        # Enforce cancellation rules
        if not is_admin and order.status not in ['pending', 'design', 'design_review']:
            return Response({
                "error": f"Cannot cancel order in '{order.status}' stage. Cancellation is only permitted before production starts."
            }, status=status.HTTP_400_BAD_REQUEST)

        reason = request.data.get('reason', 'Cancelled by user')
        old_status = order.status
        order.status = 'cancelled'
        order.cancellation_reason = reason
        order.cancelled_at = timezone.now()
        order.cancelled_by = user
        order.save()

        OrderStatusHistory.objects.create(
            order=order,
            from_status=old_status,
            to_status='cancelled',
            changed_by=user,
            notes=f"Order cancelled: {reason}"
        )

        target = order.creator if user == order.customer else order.customer
        create_notification(
            recipient=target,
            notification_type='order_status',
            title='Order Cancelled',
            message=f"Order {order.order_number} was cancelled. Reason: {reason}",
            link=f"/orders/{order.id}"
        )

        return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)


class OrderProductionUpdateView(APIView):
    """Get or log 11-stage production updates for an order."""
    permission_classes = [IsVerifiedUser]

    def _get_order(self, pk):
        return (
            Order.objects.select_related("customer", "creator").prefetch_related("production_updates").filter(pk=pk).first()
            if str(pk).isdigit()
            else Order.objects.select_related("customer", "creator").prefetch_related("production_updates").filter(order_number=pk).first()
        )

    def get(self, request, pk):
        order = self._get_order(pk)
        if not order:
            return Response({"error": "Order not found."}, status=status.HTTP_404_NOT_FOUND)
        if not (is_admin_user(request.user) or request.user in (order.customer, order.creator)):
            return Response({"error": "Not authorized to view production updates for this order."}, status=status.HTTP_403_FORBIDDEN)

        return Response(
            {
                "order_id": order.id,
                "order_number": order.order_number,
                "current_stage": order.production_stage,
                "current_stage_label": order.get_production_stage_display(),
                "estimated_completion_date": order.estimated_completion_date,
                "expected_dispatch_date": order.expected_dispatch_date,
                "courier_name": order.courier_name,
                "tracking_number": order.tracking_number,
                "updates": ProductionUpdateSerializer(order.production_updates.all(), many=True).data,
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request, pk):
        order = self._get_order(pk)
        if not order:
            return Response({"error": "Order not found."}, status=status.HTTP_404_NOT_FOUND)

        if not (is_admin_user(request.user) or order.creator == request.user):
            return Response(
                {"error": "Only the assigned creator can update production progress for this order."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if order.status == "cancelled":
            return Response(
                {"error": "Cannot update production stages for a cancelled order."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        stage = (request.data.get("stage") or "").strip().lower()
        valid_stages = dict(Order.PRODUCTION_STAGE_CHOICES)
        if stage not in valid_stages:
            return Response(
                {"error": f"Invalid production stage. Must be one of: {', '.join(valid_stages.keys())}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        description = (request.data.get("description") or "").strip()
        raw_images = request.data.get("progress_images") or []
        if isinstance(raw_images, str):
            raw_images = [raw_images] if raw_images.strip() else []
        progress_images = [str(u).strip() for u in raw_images if isinstance(u, str) and str(u).strip()]

        est_completion = request.data.get("estimated_completion_date") or None
        expected_dispatch = request.data.get("expected_dispatch_date") or None
        courier_name = (request.data.get("courier_name") or "").strip()
        tracking_number = (request.data.get("tracking_number") or "").strip()

        with transaction.atomic():
            update_obj = ProductionUpdate.objects.create(
                order=order,
                stage=stage,
                description=description,
                progress_images=progress_images,
                estimated_completion_date=est_completion,
                expected_dispatch_date=expected_dispatch,
                courier_name=courier_name or order.courier_name,
                tracking_number=tracking_number or order.tracking_number,
                updated_by=request.user,
            )

            old_status = order.status
            mapped_status = Order.STAGE_TO_ORDER_STATUS.get(stage, order.status)
            order.production_stage = stage
            if mapped_status and order.status != "cancelled":
                order.status = mapped_status
            if est_completion:
                order.estimated_completion_date = est_completion
            if expected_dispatch:
                order.expected_dispatch_date = expected_dispatch
            if courier_name:
                order.courier_name = courier_name
            if tracking_number:
                order.tracking_number = tracking_number
            if description:
                order.production_notes = description
            if stage == "delivered":
                order.completed_at = timezone.now()
            order.save()

            OrderStatusHistory.objects.create(
                order=order,
                from_status=old_status,
                to_status=order.status,
                changed_by=request.user,
                notes=description or f"Production stage: {valid_stages[stage]}",
            )

        stage_label = valid_stages[stage]
        is_shipping = stage in ("shipped", "out_for_delivery", "delivered")
        create_notification(
            recipient=order.customer,
            notification_type="order_status" if is_shipping else "production_update",
            title=f"Production Update: {stage_label}",
            message=(
                f"Order {order.order_number} is now '{stage_label}'."
                + (f" Tracking: {order.courier_name} #{order.tracking_number}." if is_shipping and order.tracking_number else "")
                + (f" {description}" if description else "")
            ).strip(),
            link=f"/orders/{order.id}",
            related_order_id=order.id,
        )

        return Response(
            {
                "update": ProductionUpdateSerializer(update_obj).data,
                "order": OrderSerializer(order).data,
            },
            status=status.HTTP_201_CREATED,
        )
