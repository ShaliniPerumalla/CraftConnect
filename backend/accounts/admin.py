from django.contrib import admin
from .models import CustomerProfile, EmailOTP, UserAccountState

admin.site.register(CustomerProfile)
admin.site.register(UserAccountState)
admin.site.register(EmailOTP)
