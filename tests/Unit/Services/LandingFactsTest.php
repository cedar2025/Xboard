<?php

namespace Tests\Unit\Services;

use App\Support\LandingFacts;
use PHPUnit\Framework\TestCase;

class LandingFactsTest extends TestCase
{
    public function test_summarize_counts_regions_and_residential(): void
    {
        $facts = LandingFacts::summarize([
            '🇯🇵 日本住宅 01',
            '日本 东京 02',
            'US-LosAngeles 住宅',
            'HK01',
            '香港 02',
            '香港 03',
            '自建中转',
        ]);

        $this->assertSame(7, $facts['node_count']);
        $this->assertSame(2, $facts['residential_count']);
        // 按节点数从多到少：香港 3、日本 2、美国 1；识别不出的节点只算进总数
        $this->assertSame(['香港', '日本', '美国'], array_column($facts['regions'], 'name'));
        $this->assertSame([3, 2, 1], array_column($facts['regions'], 'count'));
        $this->assertEqualsCanonicalizing(['日本', '美国'], array_column($facts['residential_regions'], 'name'));
    }

    public function test_english_codes_match_whole_words_only(): void
    {
        // "Node"、"Linode" 里的 de / in 不能被识别成德国、印度
        $this->assertNull(LandingFacts::regionOf('Linode Node 1'));
        $this->assertSame('德国', LandingFacts::regionOf('DE-Frankfurt')[1]);
        $this->assertSame('新加坡', LandingFacts::regionOf('sg 02')[1]);
    }

    public function test_empty_list(): void
    {
        $facts = LandingFacts::summarize([]);
        $this->assertSame(0, $facts['node_count']);
        $this->assertSame([], $facts['regions']);
    }
}
