<?php

namespace App\Support;

use App\Models\Server;

final class CertificatePin
{
    public const FIELD = 'certificate_sha256';

    public static function normalize(mixed $value): ?string
    {
        if (!is_string($value) || !preg_match('/\A(?:[0-9a-f]{64}|(?:[0-9a-f]{2}:){31}[0-9a-f]{2})\z/i', $value)) {
            return null;
        }

        return strtolower(str_replace(':', '', $value));
    }

    public static function has(mixed $server): bool
    {
        return data_get($server, 'protocol_settings.' . self::FIELD) !== null;
    }

    public static function supportsTls(?string $type, array $settings): bool
    {
        return match ($type) {
            Server::TYPE_VMESS, Server::TYPE_VLESS, Server::TYPE_HTTP, Server::TYPE_SOCKS =>
                in_array($settings['tls'] ?? 0, [1, '1'], true),
            Server::TYPE_TROJAN => in_array($settings['tls'] ?? 1, [1, '1'], true),
            Server::TYPE_ANYTLS => true,
            Server::TYPE_HYSTERIA => in_array($settings['version'] ?? 2, [1, '1', 2, '2'], true),
            Server::TYPE_TUIC => in_array($settings['version'] ?? 5, [4, '4', 5, '5'], true),
            default => false,
        };
    }

    public static function forServer(array $server): ?string
    {
        $settings = $server['protocol_settings'] ?? [];
        $pin = self::normalize($settings[self::FIELD] ?? null);
        if ($pin === null || !self::supportsTls($server['type'] ?? null, $settings)) {
            return null;
        }

        return $pin;
    }
}
