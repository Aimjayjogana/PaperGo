"""Cloudinary uploads. Images never touch the server disk; we store only secure_url."""
import os
import cloudinary
import cloudinary.uploader


class UploadError(Exception):
    pass


def _configure():
    name, key, secret = (os.getenv("CLOUDINARY_CLOUD_NAME"), os.getenv("CLOUDINARY_API_KEY"), os.getenv("CLOUDINARY_API_SECRET"))
    if not (name and key and secret):
        raise UploadError("Image storage is not set up yet. Please contact PaperGo support.")
    cloudinary.config(cloud_name=name, api_key=key, api_secret=secret, secure=True)


def _upload(data, folder, size):
    _configure()
    try:
        res = cloudinary.uploader.upload(
            data, folder=folder, resource_type="image",
            transformation=[{"width": size, "height": size, "crop": "limit"}],
        )
        return res["secure_url"]
    except Exception:
        raise UploadError("We could not upload the picture. Please try again.")


def upload_logo(data):
    return _upload(data, "papergo/logos", 500)


def upload_student_photo(data):
    return _upload(data, "papergo/students", 500)
