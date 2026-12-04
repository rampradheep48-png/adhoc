import mimetypes
import time
from pathlib import Path
from django.conf import settings
from django.shortcuts import render, redirect, get_object_or_404
from django.http import JsonResponse, HttpResponse, Http404
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.contrib.auth.decorators import login_required
from django.contrib import messages
from django.db import transaction
from django.db.models import Q
from .employee_ids import allocate_next_employee_id, preview_next_employee_id
from .search_engine import search_web, get_suggestions, get_instant_answer
from .models import Employee, DEPARTMENT_CHOICES
from .forms import LoginForm, RegisterForm, EmployeeForm


def serve_frontend_index(request):
    """
    Serves the React Frontend (built in frontend/dist/)
    directly on port 8000 so the user gets the complete modern application
    whether they visit port 8000 or port 3000!
    """
    candidates = [
        settings.BASE_DIR.parent / "frontend" / "dist" / "index.html",
        settings.BASE_DIR / "frontend" / "dist" / "index.html",
        Path("frontend/dist/index.html").resolve(),
        settings.BASE_DIR.parent / "frontend" / "index.html",
        settings.BASE_DIR / "frontend" / "index.html",
        Path("frontend/index.html").resolve(),
    ]
    for p in candidates:
        if p.exists():
            with open(p, "r", encoding="utf-8") as f:
                return HttpResponse(f.read(), content_type="text/html")
    return redirect("adhoc:employee_master")


def serve_frontend_asset(request, asset_path):
    """Serves built React/Vite static assets from frontend/dist/assets/."""
    base_candidates = [
        settings.BASE_DIR.parent / "frontend" / "dist" / "assets",
        settings.BASE_DIR / "frontend" / "dist" / "assets",
        Path("frontend/dist/assets").resolve(),
    ]
    for base in base_candidates:
        if not base.exists():
            continue
        target = (base / asset_path).resolve()
        try:
            target.relative_to(base.resolve())
        except ValueError:
            continue
        if target.is_file():
            ctype, _ = mimetypes.guess_type(str(target))
            if target.suffix == ".js":
                ctype = "application/javascript"
            elif target.suffix == ".css":
                ctype = "text/css"
            with open(target, "rb") as f:
                return HttpResponse(f.read(), content_type=ctype or "application/octet-stream")
    raise Http404("Asset not found")


def serve_frontend_style(request):
    candidates = [
        settings.BASE_DIR.parent / "frontend" / "style.css",
        settings.BASE_DIR / "frontend" / "style.css",
        Path("frontend/style.css").resolve(),
    ]
    for p in candidates:
        if p.exists():
            with open(p, "r", encoding="utf-8") as f:
                return HttpResponse(f.read(), content_type="text/css")
    raise Http404("style.css not found")


def serve_frontend_script(request):
    candidates = [
        settings.BASE_DIR.parent / "frontend" / "app.js",
        settings.BASE_DIR / "frontend" / "app.js",
        Path("frontend/app.js").resolve(),
    ]
    for p in candidates:
        if p.exists():
            with open(p, "r", encoding="utf-8") as f:
                return HttpResponse(f.read(), content_type="application/javascript")
    raise Http404("app.js not found")


def serve_frontend_procurement_script(request):
    candidates = [
        settings.BASE_DIR.parent / "frontend" / "procurement.js",
        settings.BASE_DIR / "frontend" / "procurement.js",
        Path("frontend/procurement.js").resolve(),
    ]
    for p in candidates:
        if p.exists():
            with open(p, "r", encoding="utf-8") as f:
                return HttpResponse(f.read(), content_type="application/javascript")
    raise Http404("procurement.js not found")


def home(request):
    """
    Root URL handler:
    Directly serve the modern Frontend application (Sidebar + Employee Master + Purchase)
    """
    return serve_frontend_index(request)


def search_view(request):
    """Adhoc Search - Results Page / Search Page"""
    query = request.GET.get("q", "").strip()
    if not query:
        return render(
            request,
            "adhoc/home.html",
            {
                "app_name": "Adhoc Search",
                "tagline": "Private, fast, and independent search.",
            },
        )

    category = request.GET.get("category", "all").lower()
    if category not in ("all", "news", "images", "tech"):
        category = "all"

    try:
        page = max(1, int(request.GET.get("page", 1)))
    except ValueError:
        page = 1

    start_time = time.time()
    search_data = search_web(query=query, page=page, category=category)
    duration = round(time.time() - start_time, 2)

    context = {
        "app_name": "Adhoc Search",
        "query": query,
        "category": category,
        "page": page,
        "next_page": page + 1,
        "prev_page": page - 1 if page > 1 else None,
        "results": search_data["results"],
        "instant_answer": search_data["instant_answer"],
        "suggestions": search_data["suggestions"],
        "total": search_data["total"],
        "duration": duration,
    }
    return render(request, "adhoc/search_results.html", context)


def api_suggest(request):
    """Live search suggestions JSON API"""
    query = request.GET.get("q", "").strip()
    suggestions = get_suggestions(query) if query else []
    return JsonResponse({"query": query, "suggestions": suggestions})


def api_search(request):
    """Search results JSON API"""
    query = request.GET.get("q", "").strip()
    category = request.GET.get("category", "all").lower()
    try:
        page = max(1, int(request.GET.get("page", 1)))
    except ValueError:
        page = 1

    data = search_web(query=query, page=page, category=category)
    return JsonResponse(data)


def browser_view(request):
    """Adhoc Browser Simulator view with Adhoc Search integrated"""
    return render(
        request,
        "adhoc/browser.html",
        {
            "app_name": "Adhoc Browser",
        },
    )


def login_view(request):
    """
    Django Login View:
    Authenticates user and redirects directly to Employee Master (/employees/).
    """
    default_redirect = "/employees/"
    if request.user.is_authenticated:
        return redirect(request.GET.get("next") or default_redirect)

    next_url = request.GET.get("next") or request.POST.get("next") or default_redirect

    if request.method == "POST":
        form = LoginForm(request.POST)
        if form.is_valid():
            username_or_email = form.cleaned_data["username"].strip()
            password = form.cleaned_data["password"]
            remember_me = form.cleaned_data.get("remember_me", False)

            # Authenticate via username
            user = authenticate(request, username=username_or_email, password=password)

            # If failed, attempt lookup by email
            if not user:
                try:
                    user_obj = User.objects.get(email__iexact=username_or_email)
                    user = authenticate(request, username=user_obj.username, password=password)
                except (User.DoesNotExist, User.MultipleObjectsReturned):
                    user = None

            if user is not None:
                if user.is_active:
                    login(request, user)
                    if remember_me:
                        request.session.set_expiry(60 * 60 * 24 * 30)
                    else:
                        request.session.set_expiry(0)

                    messages.success(request, f"Welcome back, {user.first_name or user.username}!")
                    return redirect(next_url)
                else:
                    messages.error(request, "This account is inactive. Please contact support.")
            else:
                messages.error(request, "Invalid username or password. Please try again.")
    else:
        form = LoginForm()

    return render(
        request,
        "adhoc/login.html",
        {
            "app_name": "Adhoc Auth",
            "form": form,
            "next": next_url,
        },
    )


def register_view(request):
    """Django Register View - Automatically directs to Employee Master after registration"""
    if request.user.is_authenticated:
        return redirect("/employees/")

    if request.method == "POST":
        form = RegisterForm(request.POST)
        if form.is_valid():
            username = form.cleaned_data["username"].strip()
            email = form.cleaned_data["email"].strip().lower()
            password = form.cleaned_data["password"]

            user = User.objects.create_user(
                username=username,
                email=email,
                password=password,
            )
            login(request, user)
            messages.success(request, f"Account created! Welcome, {username}.")
            return redirect("/employees/")
    else:
        form = RegisterForm()

    return render(
        request,
        "adhoc/register.html",
        {
            "app_name": "Adhoc Auth",
            "form": form,
        },
    )


def logout_view(request):
    """Django Logout View"""
    if request.user.is_authenticated:
        logout(request)
        messages.info(request, "You have been signed out.")
    return redirect("/login/")


@login_required
def profile_view(request):
    """User profile and account settings page"""
    return render(
        request,
        "adhoc/profile.html",
        {
            "app_name": "Adhoc Account",
            "user": request.user,
        },
    )


# -----------------------------------------------------------------------------
# EMPLOYEE MASTER UI & BACKEND
# -----------------------------------------------------------------------------

@login_required
def employee_master(request):
    """
    Employee IDs are allocated by the database-backed sequence on creation.
    """
    search_query = request.GET.get("q", "").strip()
    selected_dept = request.GET.get("dept", "").strip()
    edit_id = request.GET.get("edit", "").strip()

    # Handle adding or updating employee
    if request.method == "POST":
        action = request.POST.get("action")
        emp_instance = None
        target_pk = request.POST.get("emp_pk")
        if target_pk:
            emp_instance = get_object_or_404(Employee, pk=target_pk)

        form = EmployeeForm(request.POST, instance=emp_instance)
        if form.is_valid():
            if emp_instance:
                emp = form.save()
            else:
                with transaction.atomic():
                    emp = form.save(commit=False)
                    emp.emp_id = allocate_next_employee_id()
                    emp.save()
            verb = "updated" if emp_instance else "added"
            messages.success(request, f"Employee #{emp.emp_id} ({emp.name}) {verb} successfully!")
            return redirect("adhoc:employee_master")
        else:
            messages.error(request, "Please check the employee fields below for errors.")
    else:
        if edit_id:
            emp_to_edit = get_object_or_404(Employee, pk=edit_id)
            form = EmployeeForm(instance=emp_to_edit)
        else:
            next_id = preview_next_employee_id()
            form = EmployeeForm(initial={"emp_id": next_id, "department": "Engineering"})

    # Query employees
    qs = Employee.objects.all()
    if search_query:
        qs = qs.filter(
            Q(emp_id__icontains=search_query)
            | Q(name__icontains=search_query)
            | Q(email__icontains=search_query)
            | Q(department__icontains=search_query)
        )
    if selected_dept:
        qs = qs.filter(department=selected_dept)

    dept_choices = [c[0] for c in DEPARTMENT_CHOICES]

    context = {
        "app_name": "Employee Master",
        "employees": qs,
        "total_count": qs.count(),
        "all_count": Employee.objects.count(),
        "form": form,
        "search_query": search_query,
        "selected_dept": selected_dept,
        "departments": dept_choices,
        "edit_pk": edit_id,
    }
    return render(request, "adhoc/employee_master.html", context)


@login_required
def employee_edit(request, pk):
    """Edit an existing employee without changing stored designation data."""
    employee = get_object_or_404(Employee, pk=pk)

    if request.method == "POST":
        form = EmployeeForm(request.POST, instance=employee)
        if form.is_valid():
            form.save()
            messages.success(request, f"Employee #{employee.emp_id} updated successfully!")
            return redirect("adhoc:employee_master")
        else:
            messages.error(request, "Please fix the errors in the update form.")
    else:
        form = EmployeeForm(instance=employee)

    return render(
        request,
        "adhoc/employee_edit.html",
        {
            "app_name": "Edit Employee",
            "employee": employee,
            "form": form,
        },
    )


@login_required
def employee_delete(request, pk):
    """Delete Employee with confirmation"""
    employee = get_object_or_404(Employee, pk=pk)
    if request.method == "POST":
        emp_id = employee.emp_id
        emp_name = employee.name
        employee.delete()
        messages.success(request, f"Employee {emp_id} ({emp_name}) was deleted.")
    return redirect("adhoc:employee_master")
