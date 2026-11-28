from rest_framework import generics, status
from rest_framework.views import APIView
from rest_framework.response import Response
from .models import Notification
from .serializers import NotificationSerializer
from accounts.permissions import IsVerifiedUser

class NotificationListView(generics.ListAPIView):
    serializer_class = NotificationSerializer
    permission_classes = [IsVerifiedUser]

    def get_queryset(self):
        user = self.request.user
        qs = Notification.objects.filter(recipient=user)
        unread_only = self.request.query_params.get('unread')
        if unread_only in ['true', '1', 'True']:
            qs = qs.filter(is_read=False)
        return qs

class UnreadNotificationCountView(APIView):
    permission_classes = [IsVerifiedUser]

    def get(self, request):
        count = Notification.objects.filter(recipient=request.user, is_read=False).count()
        return Response({"unread_count": count}, status=status.HTTP_200_OK)

class MarkNotificationReadView(APIView):
    permission_classes = [IsVerifiedUser]

    def post(self, request, pk):
        try:
            notification = Notification.objects.get(pk=pk, recipient=request.user)
            notification.is_read = True
            notification.save()
            return Response({"message": "Notification marked as read."}, status=status.HTTP_200_OK)
        except Notification.DoesNotExist:
            return Response({"error": "Notification not found."}, status=status.HTTP_404_NOT_FOUND)

class MarkAllNotificationsReadView(APIView):
    permission_classes = [IsVerifiedUser]

    def post(self, request):
        Notification.objects.filter(recipient=request.user, is_read=False).update(is_read=True)
        return Response({"message": "All notifications marked as read."}, status=status.HTTP_200_OK)

class NotificationDeleteView(generics.DestroyAPIView):
    serializer_class = NotificationSerializer
    permission_classes = [IsVerifiedUser]

    def get_queryset(self):
        return Notification.objects.filter(recipient=self.request.user)


class ClearAllNotificationsView(APIView):
    permission_classes = [IsVerifiedUser]

    def delete(self, request):
        Notification.objects.filter(recipient=request.user).delete()
        return Response({"message": "All notifications cleared."}, status=status.HTTP_200_OK)

    def post(self, request):
        return self.delete(request)
