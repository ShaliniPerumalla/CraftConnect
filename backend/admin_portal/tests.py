from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status

User = get_user_model()

class AdminPortalSecurityTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.regular_user = User.objects.create_user(username='regular', email='reg@test.com', password='pass')
        self.admin_user = User.objects.create_superuser(username='superadmin', email='super@test.com', password='pass')

    def test_normal_user_denied_admin_access(self):
        self.client.force_authenticate(user=self.regular_user)
        resp = self.client.get("/api/admin/statistics/")
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_can_access_statistics(self):
        self.client.force_authenticate(user=self.admin_user)
        resp = self.client.get("/api/admin/statistics/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIn("users", resp.data)
        self.assertIn("orders", resp.data)
        self.assertIn("complaints", resp.data)
        self.assertIn("products", resp.data)

    def test_admin_can_manage_products_and_moderate_reviews(self):
        from marketplace.models import CreatorProfile, Product
        from orders.models import Order
        from reviews.models import Review

        creator_user = User.objects.create_user(username='adm_c', email='admc@test.com', password='pass')
        cp = CreatorProfile.objects.create(user=creator_user, name="Studio")
        product = Product.objects.create(creator=cp, name="Clay Pitcher", price=900, stock=4, is_active=True)
        order = Order.objects.create(customer=self.regular_user, creator=creator_user, total_amount=900, status='delivered')
        review = Review.objects.create(order=order, product=product, customer=self.regular_user, creator=creator_user, rating=2, comment="Spam review")

        # Regular user blocked from admin products
        self.client.force_authenticate(user=self.regular_user)
        self.assertEqual(self.client.get("/api/admin/products/").status_code, status.HTTP_403_FORBIDDEN)

        # Admin can toggle product is_active, delete review, delete product
        self.client.force_authenticate(user=self.admin_user)
        prod_list = self.client.get("/api/admin/products/")
        self.assertEqual(prod_list.status_code, status.HTTP_200_OK)
        self.assertEqual(len(prod_list.data), 1)

        toggle_resp = self.client.patch(f"/api/admin/products/{product.id}/", {"is_active": False}, format="json")
        self.assertEqual(toggle_resp.status_code, status.HTTP_200_OK)
        product.refresh_from_db()
        self.assertFalse(product.is_active)

        del_rev = self.client.delete(f"/api/admin/reviews/{review.id}/")
        self.assertEqual(del_rev.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(Review.objects.count(), 0)

        del_prod = self.client.delete(f"/api/admin/products/{product.id}/")
        self.assertEqual(del_prod.status_code, status.HTTP_200_OK)
        self.assertEqual(Product.objects.count(), 0)
