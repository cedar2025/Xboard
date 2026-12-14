<?php

namespace App\Console\Commands;

use App\Services\VpsAssetService;
use Illuminate\Console\Command;

/**
 * 从 JSON 批量导入/更新 VPS 资产。按 name + provider 匹配：已存在则只更新文件里给出的字段，否则新增。
 * 每条输出结果（新增/更新/无变化/失败原因），失败不中断其余；重复执行不会产生重复记录。
 *
 * JSON 可以是数组 [{...}, ...]，也可以是 {"items": [...]}。日期字段可用时间戳或 "2026-12-31"。
 * 安全红线：不导入任何密码、私钥、API 密钥或 token（这类字段会被丢弃并提示）。
 */
class ImportVpsAssets extends Command
{
    protected $signature = 'vps:import {file : JSON 文件路径} {--dry-run : 只校验并显示结果，不写入数据库}';

    protected $description = '从 JSON 批量导入或更新 VPS 资产（按 name + provider 匹配）';

    public function handle(VpsAssetService $service): int
    {
        $file = (string) $this->argument('file');
        if (!is_file($file) || !is_readable($file)) {
            $this->error("读不到文件：{$file}");
            return self::FAILURE;
        }
        $json = json_decode((string) file_get_contents($file), true);
        if (!is_array($json)) {
            $this->error('文件不是合法的 JSON：' . json_last_error_msg());
            return self::FAILURE;
        }
        $rows = array_is_list($json) ? $json : ($json['items'] ?? null);
        if (!is_array($rows)) {
            $this->error('JSON 要是数组，或带 items 数组的对象');
            return self::FAILURE;
        }
        if (!$rows) {
            $this->warn('文件里没有记录');
            return self::SUCCESS;
        }

        $dryRun = (bool) $this->option('dry-run');
        $results = $service->import($rows, $dryRun);

        $labels = ['created' => '新增', 'updated' => '更新', 'unchanged' => '无变化', 'failed' => '失败'];
        $this->table(['#', '机器', '商家', '结果', 'ID', '说明'], array_map(fn ($r) => [
            $r['index'],
            $r['name'] ?? '-',
            $r['provider'] ?? '-',
            $labels[$r['result']] ?? $r['result'],
            $r['id'] ?? '-',
            implode('；', array_filter([$r['message'], ...$r['warnings']])),
        ], $results));

        $count = array_count_values(array_column($results, 'result'));
        $this->line(sprintf(
            '%s共 %d 条：新增 %d，更新 %d，无变化 %d，失败 %d',
            $dryRun ? '[试运行，未写入] ' : '',
            count($results),
            $count['created'] ?? 0,
            $count['updated'] ?? 0,
            $count['unchanged'] ?? 0,
            $count['failed'] ?? 0,
        ));

        return ($count['failed'] ?? 0) > 0 ? self::FAILURE : self::SUCCESS;
    }
}
