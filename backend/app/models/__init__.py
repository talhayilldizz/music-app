"""Import all models to register their tables and ORM relationships."""

from app.models.user import User
from app.models.spotify_accounts import SpotifyAccount
from app.models.music_profile import MusicProfile
from app.models.tracks import Track
from app.models.artist import Artist
from app.models.track_artist import TrackArtist
from app.models.follow import Follow
from app.models.post import Post
from app.models.post_like import PostLike
from app.models.comment import Comment
from app.models.song_message import SongMessage
from app.models.streak import Streak
from app.models.daily_exchange import DailyExchange
from app.models.badges import Badge
from app.models.user_badge import UserBadge

__all__ = [
    "User",
    "SpotifyAccount",
    "MusicProfile",
    "Track",
    "Artist",
    "TrackArtist",
    "Follow",
    "Post",
    "PostLike",
    "Comment",
    "SongMessage",
    "Streak",
    "DailyExchange",
    "Badge",
    "UserBadge",
]
