from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from requirements_app.models import Requirement
from quotations.models import Quotation
from orders.models import Order, OrderStatusHistory
from marketplace.models import Category, CreatorProfile, Product

User = get_user_model()

class OrderLifecycleTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.customer = User.objects.create_user(
            username='cust_test',
            email='cust@test.com',
            password='pass'
        )
        self.creator = User.objects.create_user(
            username='creator_test',
            email='creator@test.com',
            password='pass'
        )
        setattr(self.creator, 'role', 'creator')
        self.creator.save()

        self.requirement = Requirement.objects.create(
            customer=self.customer,
            title='Custom Oak Table',
            description='Oak dining table with modern legs',
            category='Woodwork',
            budget=15000.00,
            quantity=1,
            deadline='2026-12-01',
            delivery_address='Bangalore, India'
        )

        self.quotation = Quotation.objects.create(
            requirement=self.requirement,
            creator=self.creator,
            price=14500.00,
            delivery_charge=500.00,
            description='Premium oak table crafted by hand.',
            estimated_delivery_date='2026-11-25',
            status='pending'
        )

    def test_quotation_acceptance_creates_order(self):
        self.client.force_authenticate(user=self.customer)
        response = self.client.post(f"/api/quotations/{self.quotation.id}/accept/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        order = Order.objects.filter(quotation=self.quotation).first()
        self.assertIsNotNone(order)
        self.assertEqual(order.customer, self.customer)
        self.assertEqual(order.creator, self.creator)
        self.assertEqual(float(order.total_amount), 15000.00)
        self.assertEqual(order.status, 'pending')
        self.assertEqual(order.items.count(), 1)

    def test_order_lifecycle_flow(self):
        # 1. Accept quotation -> creates order
        self.client.force_authenticate(user=self.customer)
        self.client.post(f"/api/quotations/{self.quotation.id}/accept/")
        order = Order.objects.get(quotation=self.quotation)

        # 2. Creator uploads design
        self.client.force_authenticate(user=self.creator)
        upload_resp = self.client.post(f"/api/orders/{order.id}/design-upload/", {
            "design_file_url": "https://example.com/mockup1.jpg",
            "design_notes": "First draft of oak wood finish"
        })
        self.assertEqual(upload_resp.status_code, status.HTTP_200_OK)
        order.refresh_from_db()
        self.assertEqual(order.status, 'design_review')
        self.assertEqual(order.design_status, 'submitted')

        # 3. Customer approves design
        self.client.force_authenticate(user=self.customer)
        approve_resp = self.client.post(f"/api/orders/{order.id}/design-review/", {
            "action": "approve",
            "feedback": "Looks fantastic, please proceed!"
        })
        self.assertEqual(approve_resp.status_code, status.HTTP_200_OK)
        order.refresh_from_db()
        self.assertEqual(order.status, 'production')
        self.assertEqual(order.design_status, 'approved')

        # 4. Creator marks ready for delivery
        self.client.force_authenticate(user=self.creator)
        ready_resp = self.client.patch(f"/api/orders/{order.id}/status/", {
            "status": "ready_for_delivery"
        })
        self.assertEqual(ready_resp.status_code, status.HTTP_200_OK)
        order.refresh_from_db()
        self.assertEqual(order.status, 'ready_for_delivery')

        # 5. Creator marks shipped
        ship_resp = self.client.patch(f"/api/orders/{order.id}/status/", {
            "status": "shipped",
            "tracking_number": "TRK123456",
            "courier_name": "BlueDart"
        })
        self.assertEqual(ship_resp.status_code, status.HTTP_200_OK)
        order.refresh_from_db()
        self.assertEqual(order.status, 'shipped')
        self.assertEqual(order.tracking_number, 'TRK123456')

        # 6. Delivered
        deliv_resp = self.client.patch(f"/api/orders/{order.id}/status/", {
            "status": "delivered"
        })
        self.assertEqual(deliv_resp.status_code, status.HTTP_200_OK)
        order.refresh_from_db()
        self.assertEqual(order.status, 'delivered')

    def test_invalid_transition_prevented(self):
        order = Order.objects.create(
            customer=self.customer,
            creator=self.creator,
            total_amount=1000,
            status='production'
        )
        self.client.force_authenticate(user=self.creator)
        # Attempt illegal jump from production directly to delivered
        resp = self.client.patch(f"/api/orders/{order.id}/status/", {
            "status": "delivered"
        })
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_cancellation_rules(self):
        order = Order.objects.create(
            customer=self.customer,
            creator=self.creator,
            total_amount=1000,
            status='production'
        )
        self.client.force_authenticate(user=self.customer)
        # Cannot cancel once in production
        resp = self.client.post(f"/api/orders/{order.id}/cancel/", {"reason": "Changed my mind"})
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

        # Pending order can be cancelled
        order2 = Order.objects.create(
            customer=self.customer,
            creator=self.creator,
            total_amount=500,
            status='pending'
        )
        resp2 = self.client.post(f"/api/orders/{order2.id}/cancel/", {"reason": "No longer needed"})
        self.assertEqual(resp2.status_code, status.HTTP_200_OK)
        order2.refresh_from_db()
        self.assertEqual(order2.status, 'cancelled')

    def test_multi_creator_cart_and_checkout_persists_orders_and_decrements_stock(self):
        creator2 = User.objects.create_user(username='creator2_test', email='c2@test.com', password='pass')
        cp1 = CreatorProfile.objects.create(user=self.creator, name='Creator One')
        cp2 = CreatorProfile.objects.create(user=creator2, name='Creator Two')
        cat = Category.objects.create(name='Woodwork', slug='woodwork')

        prod1 = Product.objects.create(
            creator=cp1,
            category=cat,
            name='Walnut Tray',
            price=600.00,
            stock=5,
        )
        prod2 = Product.objects.create(
            creator=cp2,
            category=cat,
            name='Oak Bowl',
            price=500.00,
            stock=3,
        )

        self.client.force_authenticate(user=self.customer)

        # Add both products to persistent cart
        res1 = self.client.post('/api/marketplace/cart/', {'product': prod1.id, 'quantity': 2}, format='json')
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        res2 = self.client.post('/api/marketplace/cart/', {'product': prod2.id, 'quantity': 1}, format='json')
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res2.data['items']), 2)
        self.assertEqual(res2.data['subtotal'], 1700.0)

        # Checkout from cart with bogus client price (backend must calculate prices!)
        checkout_res = self.client.post(
            '/api/orders/',
            {
                'from_cart': True,
                'shipping_name': 'Cust Test',
                'shipping_address': '123 Craft Lane',
                'shipping_city': 'Hyderabad',
                'shipping_state': 'Telangana',
                'shipping_pincode': '500001',
                'total_amount': 1.00,
            },
            format='json',
        )
        self.assertEqual(checkout_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(checkout_res.data['orders']), 2)

        prod1.refresh_from_db()
        prod2.refresh_from_db()
        self.assertEqual(prod1.stock, 3)
        self.assertEqual(prod2.stock, 2)

        # Cart should be empty after checkout
        cart_after = self.client.get('/api/marketplace/cart/')
        self.assertEqual(len(cart_after.data['items']), 0)

        # Creator 1 sees only their order, Creator 2 sees only their order
        self.client.force_authenticate(user=self.creator)
        c1_orders = self.client.get('/api/orders/')
        self.assertEqual(len(c1_orders.data), 1)
        self.assertEqual(float(c1_orders.data[0]['total_amount']), 1200.0)

        self.client.force_authenticate(user=creator2)
        c2_orders = self.client.get('/api/orders/')
        self.assertEqual(len(c2_orders.data), 1)
        self.assertEqual(float(c2_orders.data[0]['total_amount']), 500.0)

    def test_11_stage_production_tracking_permissions_and_notifications(self):
        from notifications.models import Notification

        other_creator = User.objects.create_user(username='other_c', email='oc@test.com', password='pass')
        order = Order.objects.create(
            customer=self.customer,
            creator=self.creator,
            total_amount=1800,
            status='pending',
            production_stage='order_confirmed',
        )

        # Customer and unrelated creator cannot post production updates
        self.client.force_authenticate(user=self.customer)
        c_post = self.client.post(
            f"/api/orders/{order.id}/production-updates/",
            {"stage": "materials_purchased", "description": "Teak acquired"},
            format="json",
        )
        self.assertEqual(c_post.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=other_creator)
        o_get = self.client.get(f"/api/orders/{order.id}/production-updates/")
        self.assertEqual(o_get.status_code, status.HTTP_403_FORBIDDEN)

        # Assigned creator updates through materials_purchased & shipped
        self.client.force_authenticate(user=self.creator)
        u1 = self.client.post(
            f"/api/orders/{order.id}/production-updates/",
            {
                "stage": "materials_purchased",
                "description": "Purchased kiln-dried walnut timber.",
                "estimated_completion_date": "2026-12-10",
                "progress_images": ["http://127.0.0.1:8000/media/progress1.jpg"],
            },
            format="json",
        )
        self.assertEqual(u1.status_code, status.HTTP_201_CREATED)
        self.assertEqual(u1.data["order"]["production_stage"], "materials_purchased")
        self.assertEqual(u1.data["order"]["status"], "production")

        u2 = self.client.post(
            f"/api/orders/{order.id}/production-updates/",
            {
                "stage": "shipped",
                "description": "Dispatched with protective crate.",
                "courier_name": "DTDC",
                "tracking_number": "DTDC987654",
            },
            format="json",
        )
        self.assertEqual(u2.status_code, status.HTTP_201_CREATED)
        self.assertEqual(u2.data["order"]["courier_name"], "DTDC")
        self.assertEqual(u2.data["order"]["tracking_number"], "DTDC987654")

        # Only the customer receives production update notifications (not other_creator)
        self.assertEqual(Notification.objects.filter(recipient=self.customer).count(), 2)
        self.assertEqual(Notification.objects.filter(recipient=other_creator).count(), 0)
