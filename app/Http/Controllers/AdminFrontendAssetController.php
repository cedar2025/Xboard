<?php

namespace App\Http\Controllers;

use App\Support\CertificatePin;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Symfony\Component\HttpFoundation\Response;

final class AdminFrontendAssetController extends Controller
{
    public const UPSTREAM_ENTRY = 'assets/index-CEIYH7i8.js';

    // Keep the module alongside the upstream bundle so its relative worker URLs still resolve.
    public const ENTRY_URL = '/assets/admin/assets/exboard-certificate-pinning';

    private const UPSTREAM_SHA256 = 'f04f09a95bfdb04fa5132e336bf87c364d4e360cb95774872ff18eb69e9bcd77';

    public function __invoke(Request $request): Response
    {
        $source = public_path('assets/admin/' . self::UPSTREAM_ENTRY);
        abort_unless(is_file($source), 404);

        $script = File::get($source);
        if (hash('sha256', $script) !== self::UPSTREAM_SHA256) {
            return redirect('/assets/admin/' . self::UPSTREAM_ENTRY);
        }

        // The checksum above fixes the version of the compiled admin bundle and its component aliases.
        $script = strtr($script, [
            'K4t=(e,t)=>py({padding_scheme:' => 'K4t=(e,t)=>py({utls:_4t,padding_scheme:',
            'Q.jsx(x4t,{form:e,t:t,prefix:"tls.ech"}),Q.jsx($y,{control:e.control,name:"padding_scheme"'
                => 'Q.jsx(x4t,{form:e,t:t,prefix:"tls.ech"}),Q.jsx(y4t,{form:e,t:t}),Q.jsx($y,{control:e.control,name:"padding_scheme"',
            'Y4t=e=>py({routing:e.optional().default({})}),X4t=({form:e})=>null'
                => 'Y4t=e=>py({tls:yy().default(0),tls_settings:fy(hy()).optional(),routing:e.optional().default({})}),X4t=SocksTlsField',
            's5t=((e,t)=>({' => 's5t=((e,t)=>withCertificatePinSchemas({',
            'return Q.jsx(Zot,{children:Q.jsx(c,{form:l,t:i})})};function a5t'
                => 'return Q.jsxs(Zot,{children:[Q.jsx(c,{form:l,t:i}),Q.jsx(CertificatePinField,{form:l,t:i,type:e})]})};function a5t',
            'qL=e=>RL(UL+"/server/manage/save",e)' => 'qL=e=>RL(UL+"/server/manage/save",prepareNodeForSave(e))',
        ]);

        $requirements = json_encode(CertificatePin::TLS_REQUIREMENTS, JSON_THROW_ON_ERROR);
        $script = "const certificatePinRequirements = {$requirements};\n" . self::FORM_SCRIPT . "\n" . $script;
        $response = response($script, 200, ['Content-Type' => 'text/javascript; charset=UTF-8'])
            ->setPublic()
            ->setMaxAge(3600)
            ->setEtag(hash('sha256', $script));
        $response->isNotModified($request);

        return $response;
    }

    private const FORM_SCRIPT = <<<'JS'
        function withCertificatePinSchemas(protocols) {
            for (const type of Object.keys(certificatePinRequirements)) {
                protocols[type].schema = protocols[type].schema.extend({
                    certificate_sha256: cy().nullable().default(null),
                });
            }
            return protocols;
        }

        function supportsCertificatePin(type, settings) {
            if (!Object.hasOwn(certificatePinRequirements, type)) return false;
            const requirement = certificatePinRequirements[type];
            if (requirement === null) return true;
            const value = settings?.[requirement.field] ?? requirement.default;
            return (Number.isInteger(value) || typeof value === "string") && requirement.values.includes(String(value));
        }

        function prepareNodeForSave(node) {
            const settings = node.protocol_settings;
            if (settings?.certificate_sha256 != null && !supportsCertificatePin(node.type, settings)) {
                return {
                    ...node,
                    protocol_settings: { ...settings, certificate_sha256: null },
                };
            }
            return node;
        }

        function SocksTlsField({ form, t }) {
            return Q.jsx($y, {
                control: form.control,
                name: "tls",
                render: ({ field }) => Q.jsxs(Gy, {
                    className: "flex items-center justify-between",
                    children: [
                        Q.jsx(Zy, { children: t("dynamic_form.http.tls.label") }),
                        Q.jsx(Yy, {
                            children: Q.jsx(oZt, {
                                checked: Number(field.value) === 1,
                                onCheckedChange: (checked) => field.onChange(checked ? 1 : 0),
                            }),
                        }),
                    ],
                }),
            });
        }

        function CertificatePinField({ form, t, type }) {
            if (!Object.hasOwn(certificatePinRequirements, type)) return null;
            const requirement = certificatePinRequirements[type];
            const settings = requirement ? { [requirement.field]: form.watch(requirement.field) } : {};
            if (!supportsCertificatePin(type, settings)) {
                return form.watch("certificate_sha256") ? Q.jsx("p", {
                    className: "text-xs text-muted-foreground",
                    children: t("certificate_pin.mode_changed", "Saving with this mode will remove certificate pinning."),
                }) : null;
            }

            return Q.jsx($y, {
                control: form.control,
                name: "certificate_sha256",
                render: ({ field }) => Q.jsxs(Gy, {
                    children: [
                        Q.jsx(Zy, {
                            className: "text-[12px] font-mono text-foreground/80",
                            children: t("certificate_pin.label", "TLS certificate SHA-256"),
                        }),
                        Q.jsx(Yy, {
                            children: Q.jsx(u8e, {
                                ...field,
                                className: "font-mono text-xs",
                                value: field.value ?? "",
                                onChange: (event) => field.onChange(event.target.value || null),
                                spellCheck: false,
                                autoComplete: "off",
                                placeholder: t("certificate_pin.placeholder", "Leave blank to disable certificate pinning"),
                            }),
                        }),
                    ],
                }),
            });
        }

        for (const [language, certificatePin] of Object.entries({
            "en-US": {
                label: "TLS certificate SHA-256",
                placeholder: "Leave blank to disable certificate pinning",
                mode_changed: "Saving with this mode will remove certificate pinning.",
            },
            "zh-CN": {
                label: "TLS 证书 SHA-256 指纹",
                placeholder: "留空则不固定证书",
                mode_changed: "保存当前模式后将取消证书固定。",
            },
            "ru-RU": {
                label: "SHA-256 сертификата TLS",
                placeholder: "Оставьте пустым, чтобы не закреплять сертификат",
                mode_changed: "Сохранение этого режима отключит закрепление сертификата.",
            },
        })) {
            const server = window.XBOARD_TRANSLATIONS?.[language]?.server;
            if (server) server.certificate_pin = certificatePin;
        }
        JS;
}
