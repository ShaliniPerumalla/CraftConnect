import os
import re
import uuid

from django.conf import settings
from django.core.files.storage import default_storage
from PIL import Image, UnidentifiedImageError
from rest_framework.exceptions import ValidationError

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": {"JPEG"},
    "image/jpg": {"JPEG"},
    "image/png": {"PNG"},
    "image/webp": {"WEBP"},
    "image/gif": {"GIF"},
}

ALLOWED_PIL_FORMATS = {"JPEG", "PNG", "WEBP", "GIF"}
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}


def get_max_image_size_bytes():
    configured = getattr(settings, "MAX_IMAGE_SIZE_BYTES", None)
    if configured:
        return int(configured)
    mb = int(os.getenv("MAX_IMAGE_UPLOAD_MB", "25"))
    return mb * 1024 * 1024


def validate_image_file(file_obj):
    """
    Validates file MIME type, extension, binary image integrity, and configurable size limit.
    Supports large image uploads (> 5 MB).
    """
    if not file_obj:
        raise ValidationError("No image file provided.")

    max_bytes = get_max_image_size_bytes()
    max_mb = max_bytes / (1024 * 1024)

    content_type = (getattr(file_obj, "content_type", "") or "").lower().split(";")[0].strip()
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise ValidationError(
            f"Unsupported image type '{content_type}'. Allowed types: JPG, PNG, WEBP, GIF."
        )

    ext = os.path.splitext(getattr(file_obj, "name", "") or "")[1].lower()
    if ext and ext not in ALLOWED_EXTENSIONS:
        raise ValidationError(
            f"Unsupported file extension '{ext}'. Allowed extensions: .jpg, .jpeg, .png, .webp, .gif."
        )

    if file_obj.size > max_bytes:
        raise ValidationError(
            f"Image size exceeds {max_mb:.0f}MB limit ({file_obj.size / (1024 * 1024):.2f}MB)."
        )

    # Verify actual image binary content using Pillow to prevent spoofed files
    try:
        file_obj.seek(0)
        with Image.open(file_obj) as img:
            img_format = (img.format or "").upper()
            img.verify()
        if img_format not in ALLOWED_PIL_FORMATS:
            raise ValidationError("Uploaded file content is not a supported image format.")
    except ValidationError:
        raise
    except (UnidentifiedImageError, Exception):
        raise ValidationError("Invalid or corrupted image file.")
    finally:
        try:
            file_obj.seek(0)
        except Exception:
            pass

    return True


def _sanitize_folder(folder):
    cleaned = re.sub(r"[^a-zA-Z0-9/_-]", "", folder or "marketplace_uploads").strip("/")
    return cleaned or "marketplace_uploads"


def _sanitize_filename(filename):
    base = os.path.basename(filename or "upload.png")
    name, ext = os.path.splitext(base)
    safe_name = re.sub(r"[^a-zA-Z0-9_-]", "_", name)[:60] or "image"
    safe_ext = ext.lower() if ext.lower() in ALLOWED_EXTENSIONS else ".png"
    return f"{safe_name}{safe_ext}"


def upload_marketplace_image(file_obj, folder="marketplace_uploads"):
    """
    Uploads an image to Cloudinary if configured, otherwise stores locally in MEDIA_ROOT.
    Returns: dict with 'url', 'public_id', and 'size'.
    """
    validate_image_file(file_obj)

    cloud_name = os.getenv("CLOUDINARY_CLOUD_NAME") or getattr(settings, "CLOUDINARY_STORAGE", {}).get("CLOUD_NAME")
    api_key = os.getenv("CLOUDINARY_API_KEY") or getattr(settings, "CLOUDINARY_STORAGE", {}).get("API_KEY")
    api_secret = os.getenv("CLOUDINARY_API_SECRET") or getattr(settings, "CLOUDINARY_STORAGE", {}).get("API_SECRET")

    if cloud_name and api_key and api_secret:
        try:
            import cloudinary
            import cloudinary.uploader

            cloudinary.config(
                cloud_name=cloud_name,
                api_key=api_key,
                api_secret=api_secret,
                secure=True,
            )

            result = cloudinary.uploader.upload(
                file_obj,
                folder=f"craftconnect/{_sanitize_folder(folder)}",
                resource_type="image",
            )

            return {
                "url": result.get("secure_url") or result.get("url"),
                "public_id": result.get("public_id"),
                "size": file_obj.size,
            }
        except Exception:
            try:
                file_obj.seek(0)
            except Exception:
                pass

    safe_folder = _sanitize_folder(folder)
    if not safe_folder.startswith("marketplace_uploads"):
        safe_folder = os.path.join("marketplace_uploads", safe_folder)
    safe_filename = f"{uuid.uuid4().hex}_{_sanitize_filename(getattr(file_obj, 'name', 'image.png'))}"
    save_path = os.path.join(safe_folder, safe_filename)
    saved_name = default_storage.save(save_path, file_obj)
    file_url = default_storage.url(saved_name)

    return {
        "url": file_url,
        "public_id": f"local_{saved_name}",
        "size": file_obj.size,
    }


def delete_marketplace_image(image_url="", public_id=""):
    """
    Safely deletes a locally stored marketplace image without allowing path traversal.
    """
    media_url = getattr(settings, "MEDIA_URL", "/media/")
    rel_path = ""
    if public_id and public_id.startswith("local_"):
        rel_path = public_id[len("local_"):]
    elif image_url and media_url in image_url:
        rel_path = image_url.split(media_url, 1)[1].lstrip("/")

    if not rel_path:
        return False

    normalized = os.path.normpath(rel_path).replace("\\", "/")
    if normalized.startswith("..") or not normalized.startswith("marketplace_uploads"):
        return False

    if default_storage.exists(normalized):
        default_storage.delete(normalized)
        return True
    return False
