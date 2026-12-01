<?php

namespace App\Http\Controllers\V2\Admin\Server;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ServerSave;
use App\Models\Server;
use App\Models\ServerGroup;
use App\Services\ServerService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class ManageController extends Controller
{
    public function getNodes(Request $request)
    {
        $servers = ServerService::getAllServers()->map(function ($item) {
            $item['groups'] = ServerGroup::whereIn('id', $item['group_ids'] ?? [])->get(['name', 'id']);
            $item['parent'] = $item->parent;
            return $item;
        });
        return $this->success($servers);
    }

    public function sort(Request $request)
    {
        ini_set('post_max_size', '1m');
        $params = $request->validate([
            '*.id' => 'numeric',
            '*.order' => 'numeric'
        ]);

        try {
            DB::beginTransaction();
            collect($params)->each(function ($item) {
                if (isset($item['id']) && isset($item['order'])) {
                    Server::where('id', $item['id'])->update(['sort' => $item['order']]);
                }
            });
            DB::commit();
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error($e);
<<<<<<< HEAD
            return $this->fail([500, __('保存失败')]);
=======
            return $this->fail([500, '保存失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d

        }
        return $this->success(true);
    }

    public function save(ServerSave $request)
    {
        $params = $request->validated();
        if ($request->input('id')) {
            $server = Server::find($request->input('id'));
            if (!$server) {
<<<<<<< HEAD
                return $this->fail([400202, __('服务器不存在')]);
=======
                return $this->fail([400202, '服务器不存在']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
            }
            try {
                $server->update($params);
                return $this->success(true);
            } catch (\Exception $e) {
                Log::error($e);
<<<<<<< HEAD
                return $this->fail([500, __('保存失败')]);
=======
                return $this->fail([500, '保存失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
            }
        }

        try {
            Server::create($params);
            return $this->success(true);
        } catch (\Exception $e) {
            Log::error($e);
<<<<<<< HEAD
            return $this->fail([500, __('创建失败')]);
=======
            return $this->fail([500, '创建失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }
    }

    public function update(Request $request)
    {
        $params = $request->validate([
            'id' => 'required|integer',
            'show' => 'nullable|integer',
            'machine_id' => 'nullable|integer',
            'enabled' => 'nullable|boolean',
        ]);

        $server = Server::find($request->id);
        if (!$server) {
<<<<<<< HEAD
            return $this->fail([400202, __('服务器不存在')]);
=======
            return $this->fail([400202, '服务器不存在']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }

        if (array_key_exists('show', $params)) {
            $server->show = (int) $params['show'];
        }
        if (array_key_exists('machine_id', $params)) {
            $server->machine_id = $params['machine_id'] ?: null;
        }
        if (array_key_exists('enabled', $params)) {
            $server->enabled = (bool) $params['enabled'];
        }

        if (!$server->save()) {
<<<<<<< HEAD
            return $this->fail([500, __('保存失败')]);
=======
            return $this->fail([500, '保存失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }

        return $this->success(true);
    }

    /**
     * 删除
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function drop(Request $request)
    {
        $request->validate([
            'id' => 'required|integer',
        ]);
        $server = Server::find($request->id);
        if (!$server) {
<<<<<<< HEAD
            return $this->fail([400202, __('服务器不存在')]);
        }
        if ($server->delete() === false) {
            return $this->fail([500, __('删除失败')]);
=======
            return $this->fail([400202, '服务器不存在']);
        }
        if ($server->delete() === false) {
            return $this->fail([500, '删除失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }

        return $this->success(true);
    }

    /**
     * 批量删除节点
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function batchDelete(Request $request)
    {
        $request->validate([
            'ids' => 'required|array',
            'ids.*' => 'integer',
        ]);

        $ids = $request->input('ids');
        if (empty($ids)) {
<<<<<<< HEAD
            return $this->fail([400, __('请选择要删除的节点')]);
=======
            return $this->fail([400, '请选择要删除的节点']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }

        try {
            $deleted = Server::whereIn('id', $ids)->delete();
            if ($deleted === false) {
<<<<<<< HEAD
                return $this->fail([500, __('批量删除失败')]);
=======
                return $this->fail([500, '批量删除失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
            }
            return $this->success(true);
        } catch (\Exception $e) {
            Log::error($e);
<<<<<<< HEAD
            return $this->fail([500, __('批量删除失败')]);
=======
            return $this->fail([500, '批量删除失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }
    }

    /**
     * 重置节点流量
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function resetTraffic(Request $request)
    {
        $request->validate([
            'id' => 'required|integer',
        ]);

        $server = Server::find($request->id);
        if (!$server) {
<<<<<<< HEAD
            return $this->fail([400202, __('服务器不存在')]);
=======
            return $this->fail([400202, '服务器不存在']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }

        try {
            $server->u = 0;
            $server->d = 0;
            $server->save();
            
            Log::info("Server {$server->id} ({$server->name}) traffic reset by admin");
            return $this->success(true);
        } catch (\Exception $e) {
            Log::error($e);
<<<<<<< HEAD
            return $this->fail([500, __('重置失败')]);
=======
            return $this->fail([500, '重置失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }
    }

    /**
     * 批量重置节点流量
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function batchResetTraffic(Request $request)
    {
        $request->validate([
            'ids' => 'required|array',
            'ids.*' => 'integer',
        ]);

        $ids = $request->input('ids');
        if (empty($ids)) {
<<<<<<< HEAD
            return $this->fail([400, __('请选择要重置的节点')]);
=======
            return $this->fail([400, '请选择要重置的节点']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }

        try {
            Server::whereIn('id', $ids)->update([
                'u' => 0,
                'd' => 0,
            ]);
            
            Log::info("Servers " . implode(',', $ids) . " traffic reset by admin");
            return $this->success(true);
        } catch (\Exception $e) {
            Log::error($e);
<<<<<<< HEAD
            return $this->fail([500, __('批量重置失败')]);
=======
            return $this->fail([500, '批量重置失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }
    }

    /**
     * 批量更新节点属性（show等）
     */
    public function batchUpdate(Request $request)
    {
        $params = $request->validate([
            'ids' => 'required|array',
            'ids.*' => 'integer',
            'show' => 'nullable|integer|in:0,1',
            'enabled' => 'nullable|boolean',
            'machine_id' => 'nullable|integer',
        ]);

        $ids = $params['ids'];
        if (empty($ids)) {
<<<<<<< HEAD
            return $this->fail([400, __('请选择要更新的节点')]);
=======
            return $this->fail([400, '请选择要更新的节点']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }

        $update = [];
        if (array_key_exists('show', $params) && $params['show'] !== null) {
            $update['show'] = (int) $params['show'];
        }
        if (array_key_exists('enabled', $params) && $params['enabled'] !== null) {
            $update['enabled'] = (bool) $params['enabled'];
        }
        if (array_key_exists('machine_id', $params)) {
            $update['machine_id'] = $params['machine_id'] ?: null;
        }

        if (empty($update)) {
<<<<<<< HEAD
            return $this->fail([400, __('没有可更新的字段')]);
=======
            return $this->fail([400, '没有可更新的字段']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }

        try {
            $servers = Server::whereIn('id', $ids)->get();
            DB::transaction(function () use ($servers, $update) {
                /** @var Server $server */
                foreach ($servers as $server) {
                    $server->update($update);
                }
            });
            return $this->success(true);
        } catch (\Exception $e) {
            Log::error($e);
<<<<<<< HEAD
            return $this->fail([500, __('批量更新失败')]);
=======
            return $this->fail([500, '批量更新失败']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }
    }

    /**
     * 复制节点
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function copy(Request $request)
    {
        $server = Server::find($request->input('id'));
        if (!$server) {
<<<<<<< HEAD
            return $this->fail([400202, __('服务器不存在')]);
=======
            return $this->fail([400202, '服务器不存在']);
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
        }

        $copiedServer = $server->replicate();
        $copiedServer->show = 0;
        $copiedServer->code = null;
        $copiedServer->u = 0;
        $copiedServer->d = 0;
        $copiedServer->save();

        return $this->success(true);
    }

    /**
     * Generate ECH (Encrypted Client Hello) key pair.
     * Returns PEM-encoded ECH key (server-side) and ECH config (client-side).
     */
    public function generateEchKey(Request $request)
    {
        $publicName = $request->input('public_name', 'ech.example.com');
        if (strlen($publicName) < 1 || strlen($publicName) > 253) {
            throw new ApiException('public_name must be a valid domain (1-253 bytes)');
        }

        // Generate X25519 key pair
        $privateKey = random_bytes(32);
        $publicKey = sodium_crypto_scalarmult_base($privateKey);

        $configId = random_int(0, 255);

        // Build ECHConfigContents (draft-ietf-tls-esni-18)
        $contents = '';
        $contents .= pack('C', $configId);                // config_id
        $contents .= pack('n', 0x0020);                   // kem_id: DHKEM(X25519)
        $contents .= pack('n', 32) . $publicKey;          // public_key (length-prefixed)
        // cipher_suites: 2 suites × 4 bytes = 8 bytes
        $contents .= pack('n', 8);                        // cipher_suites byte length
        $contents .= pack('nn', 0x0001, 0x0001);          // HKDF-SHA256 + AES-128-GCM
        $contents .= pack('nn', 0x0001, 0x0003);          // HKDF-SHA256 + ChaCha20Poly1305
        $contents .= pack('C', 0);                        // max_name_length
        $contents .= pack('C', strlen($publicName)) . $publicName;
        $contents .= pack('n', 0);                        // extensions: empty

        // ECHConfig = version(2) + length(2) + contents
        $echConfig = pack('n', 0xfe0d) . pack('n', strlen($contents)) . $contents;

        // ECHConfigList = total_length(2) + configs
        $echConfigList = pack('n', strlen($echConfig)) . $echConfig;

        // ECH Keys = private_key_len(2) + key(32) + config_len(2) + config
        $echKeysPayload = pack('n', 32) . $privateKey . pack('n', strlen($echConfig)) . $echConfig;

        $keyPem = "-----BEGIN ECH KEYS-----\n"
            . chunk_split(base64_encode($echKeysPayload), 64, "\n")
            . "-----END ECH KEYS-----";

        $configPem = "-----BEGIN ECH CONFIGS-----\n"
            . chunk_split(base64_encode($echConfigList), 64, "\n")
            . "-----END ECH CONFIGS-----";

        return $this->success([
            'key' => $keyPem,
            'config' => $configPem,
        ]);
    }
}
