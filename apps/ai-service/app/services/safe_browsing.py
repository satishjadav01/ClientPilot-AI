from __future__ import annotations

import ipaddress
import socket
from dataclasses import dataclass
from typing import Callable
from urllib.parse import urlparse

MAX_REDIRECTS = 5
MAX_PAGE_SIZE_BYTES = 2 * 1024 * 1024  # 2 MB HTML/text budget
MAX_EXECUTION_TIME_MS = 15_000
MAX_SCREENSHOT_BYTES = 500 * 1024  # 500 KB cap

BLOCKED_HOSTNAMES = {
    "localhost",
    "localhost.localdomain",
    "0.0.0.0",
    "127.0.0.1",
    "::1",
    "metadata.google.internal",
    "metadata",
    "169.254.169.254",
    "100.100.100.200",
}

BLOCKED_HOSTNAME_SUFFIXES = (
    ".local",
    ".internal",
    ".localhost",
    ".localdomain",
)

DANGEROUS_FILE_EXTENSIONS = (
    ".exe",
    ".msi",
    ".dmg",
    ".pkg",
    ".deb",
    ".rpm",
    ".bat",
    ".cmd",
    ".sh",
    ".ps1",
    ".vbs",
    ".scr",
    ".apk",
    ".iso",
    ".zip",
    ".tar",
    ".gz",
    ".7z",
)


class UnsafeUrlError(ValueError):
    """Raised when a URL violates safe browsing SSRF or scheme controls."""


@dataclass(frozen=True)
class ValidatedUrl:
    url: str
    hostname: str
    scheme: str
    resolved_ips: list[str]


def _is_disallowed_ip(ip_str: str) -> bool:
    ip_obj = ipaddress.ip_address(ip_str)
    return (
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_multicast
        or ip_obj.is_reserved
        or ip_obj.is_unspecified
    )


def _default_dns_resolver(hostname: str) -> list[str]:
    infos = socket.getaddrinfo(hostname, None, proto=socket.IPPROTO_TCP)
    ips: list[str] = []
    for info in infos:
        sockaddr = info[4]
        if sockaddr and isinstance(sockaddr[0], str):
            ip = sockaddr[0].split("%")[0]
            if ip not in ips:
                ips.append(ip)
    return ips


def validate_public_url(
    raw_url: str,
    dns_resolver: Callable[[str], list[str]] | None = None,
) -> ValidatedUrl:
    """
    Validate that a URL is a public HTTP/HTTPS target and does not resolve
    to localhost, private IP ranges, link-local, or cloud metadata endpoints.
    """
    candidate = raw_url.strip()
    if not candidate:
        raise UnsafeUrlError("URL cannot be empty.")

    if "://" not in candidate:
        candidate = f"https://{candidate}"

    parsed = urlparse(candidate)
    scheme = parsed.scheme.lower()
    if scheme not in ("http", "https"):
        raise UnsafeUrlError(f"Unsupported URL scheme '{scheme}'. Only HTTP and HTTPS are allowed.")

    if not parsed.netloc or not parsed.hostname:
        raise UnsafeUrlError("URL must include a valid public hostname.")

    if parsed.username or parsed.password:
        raise UnsafeUrlError("URLs containing embedded credentials are not allowed.")

    hostname = parsed.hostname.strip().lower().rstrip(".")
    if hostname in BLOCKED_HOSTNAMES or any(
        hostname.endswith(suffix) for suffix in BLOCKED_HOSTNAME_SUFFIXES
    ):
        raise UnsafeUrlError(f"Access to restricted host '{hostname}' is blocked.")

    # Direct IP literal check
    try:
        if _is_disallowed_ip(hostname):
            raise UnsafeUrlError(f"Access to non-public IP '{hostname}' is blocked.")
        return ValidatedUrl(
            url=parsed.geturl(),
            hostname=hostname,
            scheme=scheme,
            resolved_ips=[hostname],
        )
    except ValueError:
        pass

    if "." not in hostname:
        raise UnsafeUrlError(f"Hostname '{hostname}' must be a fully qualified public domain.")

    resolver = dns_resolver or _default_dns_resolver
    try:
        resolved_ips = resolver(hostname)
    except socket.gaierror as exc:
        raise UnsafeUrlError(f"Could not resolve hostname '{hostname}': {exc}") from exc

    if not resolved_ips:
        raise UnsafeUrlError(f"No public IP addresses resolved for '{hostname}'.")

    for ip_str in resolved_ips:
        if _is_disallowed_ip(ip_str):
            raise UnsafeUrlError(
                f"Hostname '{hostname}' resolves to restricted IP '{ip_str}'."
            )

    return ValidatedUrl(
        url=parsed.geturl(),
        hostname=hostname,
        scheme=scheme,
        resolved_ips=resolved_ips,
    )


def is_download_or_binary_url(url: str) -> bool:
    path = urlparse(url).path.lower()
    return any(path.endswith(ext) for ext in DANGEROUS_FILE_EXTENSIONS)
