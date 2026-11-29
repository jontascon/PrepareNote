"""
URL configuration for preparenote project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""

from django.contrib import admin
from django.urls import path
from preparenote.quickstart import views
from preparenote.exams import views as exam_views
from preparenote.reports import views as report_views
from preparenote.accounts import views as account_views

urlpatterns = [
    path("admin/", admin.site.urls),
    path("createUser/", views.createUser, name="createUser"),
    path("getUser/", views.getUser, name="getUser"),
    path("logout/", views.logoutUser, name="logout"),
    path("profile/", account_views.profile, name="profile"),
    path("profile/password/", account_views.changePassword, name="changePassword"),
    path("notes/", views.notes, name="notes"),
    path("notes/public/", views.publicNotes, name="publicNotes"),
    path("bookmarks/", views.bookmarks, name="bookmarks"),
    path("contributors/favorites/", views.favoriteContributors, name="favoriteContributors"),
    path("contributors/<int:user_id>/favorite/", views.favoriteContributor, name="favoriteContributor"),
    path("contributors/<int:user_id>/notes/", views.contributorNotes, name="contributorNotes"),
    path("notes/<int:note_id>/bookmark/", views.bookmarkNote, name="bookmarkNote"),
    path("notes/<int:note_id>/", views.noteDetail, name="noteDetail"),
    path("notes/<int:note_id>/report/", report_views.reportNote, name="reportNote"),
    path("notes/<int:note_id>/reports/", report_views.listReports, name="listReports"),
    path("notes/<int:note_id>/removeReport/<int:reporter_id>", report_views.removeReport, name="removeReport"),
    path("notes/<int:note_id>/removeReport/", report_views.removeReport, name="removeReport"),
    path("notes/<int:note_id>/removeReportedNote/", report_views.removeReportedNote, name="removeReportedNote"),
    path("reports/", report_views.listReportQueue, name="listReportQueue"),
    path("exams/", exam_views.exams, name="exams")
]
