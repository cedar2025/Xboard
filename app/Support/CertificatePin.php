<?php

namespace App\Support;

use App\Models\Server;

final class CertificatePin
{
    public const FIELD = 'certificate_sha256';

    public const TLS_REQUIREMENTS = [
        Server::TYPE_VMESS => ['field' => 'tls', 'values' => ['1'], 'default' => 0],
        Server::TYPE_VLESS => ['field' => 'tls', 'values' => ['1'], 'default' => 0],
        Server::TYPE_HTTP => ['field' => 'tls', 'values' => ['1'], 'default' => 0],
        Server::TYPE_SOCKS => ['field' => 'tls', 'values' => ['1'], 'default' => 0],
        Server::TYPE_TROJAN => ['field' => 'tls', 'values' => ['1'], 'default' => 1],
        Server::TYPE_ANYTLS => null,
        Server::TYPE_HYSTERIA => ['field' => 'version', 'values' => ['1', '2'], 'default' => 2],
        Server::TYPE_TUIC => ['field' => 'version', 'values' => ['4', '5'], 'default' => 5],
    ];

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
        if ($type === null || !array_key_exists($type, self::TLS_REQUIREMENTS)) {
            return false;
        }

        $requirement = self::TLS_REQUIREMENTS[$type];
        if ($requirement === null) {
            return true;
        }

        $value = $settings[$requirement['field']] ?? $requirement['default'];

        return (is_int($value) || is_string($value)) && in_array((string) $value, $requirement['values'], true);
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
