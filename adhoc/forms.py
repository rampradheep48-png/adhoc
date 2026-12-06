from django import forms
from django.contrib.auth.models import User
from django.core.exceptions import ValidationError


class LoginForm(forms.Form):
    username = forms.CharField(
        max_length=150,
        widget=forms.TextInput(
            attrs={
                "class": "auth-input",
                "placeholder": "Enter username or email",
                "autocomplete": "username",
                "autofocus": True,
                "id": "id_username",
            }
        ),
        label="Username or Email",
    )
    password = forms.CharField(
        widget=forms.PasswordInput(
            attrs={
                "class": "auth-input",
                "placeholder": "Enter your password",
                "autocomplete": "current-password",
                "id": "id_password",
            }
        ),
        label="Password",
    )
    remember_me = forms.BooleanField(
        required=False,
        initial=True,
        widget=forms.CheckboxInput(
            attrs={
                "class": "auth-checkbox",
                "id": "id_remember_me",
            }
        ),
        label="Remember me for 30 days",
    )


class RegisterForm(forms.Form):
    username = forms.CharField(
        max_length=150,
        widget=forms.TextInput(
            attrs={
                "class": "auth-input",
                "placeholder": "Choose a username",
                "autocomplete": "username",
                "autofocus": True,
            }
        ),
        label="Username",
    )
    email = forms.EmailField(
        required=True,
        widget=forms.EmailInput(
            attrs={
                "class": "auth-input",
                "placeholder": "name@example.com",
                "autocomplete": "email",
            }
        ),
        label="Email address",
    )
    password = forms.CharField(
        widget=forms.PasswordInput(
            attrs={
                "class": "auth-input",
                "placeholder": "Create a strong password (min 6 chars)",
                "autocomplete": "new-password",
                "id": "id_reg_password",
            }
        ),
        label="Password",
    )
    confirm_password = forms.CharField(
        widget=forms.PasswordInput(
            attrs={
                "class": "auth-input",
                "placeholder": "Repeat your password",
                "autocomplete": "new-password",
                "id": "id_confirm_password",
            }
        ),
        label="Confirm Password",
    )
    terms = forms.BooleanField(
        required=True,
        initial=True,
        widget=forms.CheckboxInput(
            attrs={
                "class": "auth-checkbox",
                "id": "id_terms",
            }
        ),
        label="I agree to the Terms of Service and Privacy Policy",
    )

    def clean_username(self):
        username = self.cleaned_data.get("username", "").strip()
        if User.objects.filter(username__iexact=username).exists():
            raise ValidationError("This username is already taken. Please choose another.")
        if len(username) < 3:
            raise ValidationError("Username must be at least 3 characters long.")
        return username

    def clean_email(self):
        email = self.cleaned_data.get("email", "").strip().lower()
        if User.objects.filter(email__iexact=email).exists():
            raise ValidationError("An account with this email already exists.")
        return email

    def clean(self):
        cleaned_data = super().clean()
        password = cleaned_data.get("password")
        confirm = cleaned_data.get("confirm_password")
        if password and confirm and password != confirm:
            self.add_error("confirm_password", "Passwords do not match.")
        if password and len(password) < 6:
            self.add_error("password", "Password must be at least 6 characters.")
        return cleaned_data


class EmployeeForm(forms.ModelForm):
    """Employee Master form with a server-generated ID for new employees."""
    class Meta:
        from .models import Employee
        model = Employee
        fields = ["emp_id", "name", "email", "department"]
        widgets = {
            "emp_id": forms.TextInput(
                attrs={
                    "class": "form-control",
                    "placeholder": "Generated automatically",
                    "id": "emp_id_input",
                }
            ),
            "name": forms.TextInput(
                attrs={
                    "class": "form-control",
                    "placeholder": "Full Name",
                    "id": "emp_name_input",
                }
            ),
            "email": forms.EmailInput(
                attrs={
                    "class": "form-control",
                    "placeholder": "name@company.com",
                    "id": "emp_email_input",
                }
            ),
            "department": forms.Select(
                attrs={
                    "class": "form-control form-select",
                    "id": "emp_dept_input",
                }
            ),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if not self.instance.pk:
            self.fields["emp_id"].required = False
            self.fields["emp_id"].widget.attrs["readonly"] = "readonly"

    def clean_emp_id(self):
        if not self.instance.pk:
            return ""
        return self.cleaned_data["emp_id"]

