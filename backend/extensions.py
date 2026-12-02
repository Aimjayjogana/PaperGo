from flask_sqlalchemy import SQLAlchemy
from flask_jwt_extended import JWTManager
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address

db = SQLAlchemy()
jwt = JWTManager()
# Per-IP by default; some endpoints override key_func (per school).
limiter = Limiter(key_func=get_remote_address, default_limits=["300 per minute"])
