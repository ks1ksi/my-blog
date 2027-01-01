---
title: MySQL 메타데이터 락은 무엇일까
description: "메타데이터 락이 무엇이고, ALTER가 락을 기다리거나 쥐고 있을 때 쿼리가 왜 밀리는지 MySQL 8.4.7 소스코드와 실험으로 정리"
date: 2027-01-02
draft: false
tags:
  - "cs"
  - "db"
---

## 메타데이터 락이 뭔데?

메타데이터 락(metadata lock, MDL)은 테이블의 정의를 지키는 락이다. `SELECT`를 하는 도중에 다른 세션이 읽고 있는 컬럼을 지우면 곤란하니까, 쿼리는 테이블을 열 때 [MDL부터 잡는다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/sql_base.cc#L2747-L2789).

로우 락(row lock)은 행의 값을 지킨다. 두 락은 잡는 곳도 다르다. MySQL은 서버와 스토리지 엔진으로 나뉘어 있다. 서버는 SQL을 해석하고 테이블을 열어 실행하고, InnoDB 같은 엔진은 [정해진 인터페이스](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/handler.h#L4198-L4201)로 서버의 요청을 받아 행을 읽고 쓴다.

그래서 쿼리는 서버에서 테이블을 열 때 MDL을 먼저 잡고, 행을 잠가야 하면 그다음 InnoDB가 행을 읽으면서 [로우 락을 잡는다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/row/row0sel.cc#L5240-L5242). 코드도 MDL은 서버의 `mdl.cc`, 로우 락은 InnoDB의 `lock0lock.cc`에 따로 있다. 이 글의 소스코드는 MySQL 8.4.7 기준이다. InnoDB의 락을 보여 주는 `performance_schema.data_locks`에 MDL이 안 나오는 것도 이래서다. MDL은 `metadata_locks`에서 봐야 한다.

| | 로우 락 | MDL |
|---|---|---|
| 무엇을 지키나 | 행의 값 | 테이블의 정의 |
| 어디서 잡나 | InnoDB | MySQL 서버 |
| 일반 `SELECT`도 락을 잡나 | [보통 안 잡는다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/row/row0sel.cc#L4824-L4830) | [잡는다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/table.h#L2797-L2802) |
| 같은 테이블에 `UPDATE` 두 개를 하면 서로 기다리나 | 같은 행을 고치면 기다린다 | 안 기다린다. 둘 다 잡지만 같이 잡을 수 있다 |
| 얼마나 기다리나 (타임아웃 기본값) | [50초](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/handler/ha_innodb.cc#L1088-L1092) | [1년](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/sys_vars.cc#L2316-L2320) |

`SELECT ... FOR UPDATE`나 `UPDATE`는 둘 다 잡는다. 로우 락은 찾은 행에, MDL은 테이블에 걸린다. 아래 그림에서 `SELECT`와 `UPDATE`는 트랜잭션 안에서 실행하고 아직 커밋하지 않은 상태, `ALTER`는 마지막에 혼자만 잡는 MDL을 쥔 상태다. `id`는 PK다.

<mdl-scope>

| 실행한 쿼리 | 로우 락 | MDL | 기다리는 다른 쿼리 |
|---|---|---|---|
| `SELECT ... WHERE id = 1` | 안 잡는다 | 같이 잡는다 | `ALTER` |
| `SELECT ... WHERE id = 1 FOR UPDATE`, `UPDATE ... WHERE id = 1` | `id`가 1인 행 | 같이 잡는다 | 같은 행의 `UPDATE`, `ALTER` |
| `ALTER TABLE` | 안 잡는다 | 혼자만 잡는다 | 모두 |

</mdl-scope>

일반 `SELECT`는 행을 안 잠가도 MDL은 잡는다. 읽기만 한 트랜잭션이 `ALTER`를 막는 이유다.

`WHERE`에 쓸 인덱스가 없으면 로우 락은 훨씬 많은 행에 걸린다. 기본 격리 수준인 `REPEATABLE READ`에서는 읽은 행을 모두 잠근다. MDL은 그래도 테이블에 하나다.

### 누구랑 같이 잡을 수 있나

MDL에도 종류가 있다. `SELECT`는 `SHARED_READ`(SR), `INSERT`, `UPDATE`, [`SELECT ... FOR UPDATE`](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/parse_tree_nodes.h#L753-L758)는 `SHARED_WRITE`(SW), `ALTER`는 처음에 [`SHARED_UPGRADABLE`(SU)](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/parse_tree_nodes.cc#L3223-L3225)을 잡는다. 서로 같이 잡을 수 있는지는 [`mdl.cc` 주석](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/mdl.cc#L2194-L2206)에 표로 나와 있다. 필요한 것만 옮겼다.

```text
 Request  |  Granted requests for lock
  type    |  SR  SW  SU  X
----------+------------------
  SR      |  +   +   +   -
  SW      |  +   +   +   -
  SU      |  +   +   -   -
  X       |  -   -   -   -
```

SU는 SR, SW와 같이 잡을 수 있어서 `ALTER`가 SU만 쥔 동안에는 읽기와 쓰기가 된다. `EXCLUSIVE`(X)는 아무와도 같이 못 잡는다.

`ALTER`는 마지막에 [SU를 X로 올린다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/sql_table.cc#L13834-L13841).

```cpp
    // Upgrade to EXCLUSIVE before commit.
    if (wait_while_table_is_used(thd, table, HA_EXTRA_PREPARE_FOR_RENAME))
      goto rollback;
```

여기에는 알고리즘을 확인하는 조건이 없다. `ALGORITHM=INSTANT`도, `ALGORITHM=INPLACE, LOCK=NONE`도 X를 잡는다. `INSTANT`에는 `LOCK=NONE`을 같이 적을 수도 없다. 적으면 에러가 난다.

## `ALTER`가 락을 기다릴 때

X를 잡으려면 먼저 락을 쥔 세션이 모두 놓아야 한다.

<mdl-graph case="wait">

```text
세션 A   BEGIN; SELECT ...;  (커밋 안 함)   → SR을 쥐고 있음
세션 B   ALTER TABLE ...                    → SU를 쥔 채로 X를 기다림
세션 C   SELECT ...                         → B 뒤에서 기다림
```

</mdl-graph>

A는 쿼리가 끝났는데도 락을 쥐고 있다. 트랜잭션 안에서는 [커밋이나 롤백을 할 때까지](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/sql_parse.cc#L5002-L5013) MDL을 놓지 않기 때문이다.

C가 잡으려는 SR은 A의 SR과 같이 잡을 수 있다. 그래도 기다리는 이유는 [`can_grant_lock()`](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/mdl.cc#L2396-L2414)에 있다. 이미 잡힌 락을 보기 전에 기다리는 락(`m_waiting`)부터 확인한다.

```cpp
  if (!(m_waiting.bitmap() & waiting_incompat_map)) {
    if (!(fast_path_granted_bitmap() & granted_incompat_map)) {
      if (!(m_granted.bitmap() & granted_incompat_map))
        can_grant = true;
```

[기다리는 락에 대한 표](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/mdl.cc#L2257-L2269)는 따로 있고, 여기서 SR은 기다리는 X보다 우선순위가 낮다. 그래서 X가 대기 줄에 들어가면 그 뒤에 새로 락을 잡는 `SELECT`도 기다린다.

로컬에 8.4.7을 띄우고 A의 커밋을 300ms 정도 미뤄 봤다. 한 번 잰 값이다. `ALTER`는 X를 318ms 기다렸고, 뒤에 온 `SELECT`는 `ALTER`가 끝날 때까지 360ms를 기다렸다.

### `lock_wait_timeout`을 걸면

이 경우는 `ALTER`가 기다리는 시간을 줄이면 된다.

```sql
SET SESSION lock_wait_timeout = 2;
ALTER TABLE ...;
```

X로 올릴 때 [이 시간만큼만 기다린다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/sql_base.cc#L2548-L2550). 2초로 두고 해보니 `ALTER`는 2초 뒤에 에러로 끝났고, A가 아직 열려 있어도 밀려 있던 `SELECT`는 바로 실행됐다.

타임아웃은 락을 기다리는 시간만 제한한다. `ALTER`가 X를 잡은 다음에 걸리는 시간은 못 줄인다. 999행, 파티션 1,800개, 세컨더리 인덱스 8개인 테이블에서 타임아웃을 1초로 두고 `INSTANT`로 컬럼을 추가했더니, `ALTER`는 에러 없이 끝났고 `SELECT`는 1.3초를 멈췄다.

## `ALTER`가 락을 쥐고 일할 때

X를 잡은 다음에는 [이런 주석](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/sql_table.cc#L13859-L13863)이 나온다.

```cpp
      We have mostly completed the operation at this point, there should
      be no long waits left.
```

오래 기다릴 일은 없을 거라고 한다. 정말 그런지 주문 테이블을 하나 만들어서 재봤다. 1,000만 행이고, 하루에 하나씩 1년 치 파티션 365개와 세컨더리 인덱스 3개가 있다.

이 테이블에 `INSTANT` 두 가지를 번갈아 실행하고, 그동안 다른 `SELECT`가 제일 오래 멈춘 시간을 쟀다. 7번씩 잰 중앙값이다.

| `INSTANT`로 한 일 | `SELECT`가 멈춘 시간 |
|---|---:|
| 컬럼 기본값 변경 | 47ms |
| 컬럼 추가 | 1,123ms |

둘 다 기존 행을 고치지 않는데 컬럼을 추가할 때만 1초 넘게 멈췄다. [`INSTANT`를 커밋하는 함수](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/dict/dict0inst.cc#L238-L271)에서 둘의 경로가 갈린다. [기본값만 바꾸면](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/dict/dict0inst.cc#L203-L205) 통계를 그대로 두고, 컬럼을 추가하거나 삭제하면 통계를 지운다. 옵티마이저가 인덱스를 고를 때 쓰는 통계다.

<mdl-graph case="hold">

```text
세션 B   ALTER TABLE ...    → X를 잡음
                            → 통계를 지우고 커밋
                            → 테이블을 다시 열면서 파티션마다 통계 계산
세션 C   SELECT ...         → B가 끝날 때까지 기다림
```

</mdl-graph>

### 지운 통계를 누가 다시 만드나

통계를 지우는 건 [`innobase_discard_table()`](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/handler/handler0alter.cc#L705-L717)이다. 메모리에 있던 테이블 정보도 버리도록 표시한다.

`ALTER`는 커밋한 다음 [테이블을 다시 연다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/sql_table.cc#L14085-L14102). 이때 들고 있던 MDL을 그대로 넘기므로 아직 X다.

```cpp
    new_table_list.mdl_request.ticket =
        alter_ctx->is_table_renamed() ? alter_ctx->target_mdl_request.ticket
                                      : mdl_ticket;
```

파티션 테이블을 열면 [파티션을 하나씩 돌면서](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/handler/ha_innopart.cc#L884-L888) 통계를 준비한다.

```cpp
  for (uint part_id = 0; part_id < m_tot_parts; part_id++) {
    innobase_copy_frm_flags_from_table_share(
        m_part_share->get_table_part(part_id), table->s);
    dict_stats_init(m_part_share->get_table_part(part_id));
  }
```

평소에는 저장된 통계를 읽는다. 지금은 방금 지웠기 때문에 [그 자리에서 다시 계산한다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/dict/dict0stats.cc#L2937-L2947).

```cpp
          if (dict_stats_auto_recalc_is_enabled(table)) {
            return (dict_stats_update(table, DICT_STATS_RECALC_PERSISTENT));
          }
```

통계를 저장하는 `innodb_stats_persistent`와 자동으로 다시 계산하는 `innodb_stats_auto_recalc`가 켜져 있을 때의 동작이고, 둘 다 기본으로 켜져 있다.

### 실제로 지워졌다가 돌아오는지 보기

약 10만 행, 파티션 32개 테이블에 `INSTANT`로 컬럼을 추가하면서 1ms 정도마다 `mysql.innodb_table_stats`를 조회했다. 통계는 파티션마다 한 행이라 처음에는 32행이다. 한 번 실행한 기록이다.

<mdl-rows>

| `ALTER` 시작 후 | `ALTER`가 쥔 락 | 남아 있는 통계 |
|---:|---|---:|
| 1.9ms | SU | 32행 |
| 2.9ms | X | 29행 |
| 4.9ms | X | 13행 |
| 6.8ms | X | 0행 |
| 12.6ms | X | 2행 |
| 19.2ms | X | 14행 |
| 27.6ms | X | 30행 |
| 28.5ms | 없음 | 32행 |

</mdl-rows>

X를 쥔 동안 통계가 0행까지 줄었다가 파티션 하나씩 다시 생겼다. 다 돌아온 다음 조회에서는 X가 풀려 있었다.

호출 스택도 모아 봤다. `INSTANT` 컬럼 추가와 삭제를 1초 동안 반복하면서, 각 함수가 스택에 있던 횟수를 셌다.

```text
306  mysql_inplace_alter_table
228    open_table
215      ha_innopart::open
203        dict_stats_update
```

`mysql_inplace_alter_table`이 잡힌 306번 중 203번(66%)이 테이블을 다시 열면서 통계를 읽고, 계산하고, 저장하는 중이었다. 짧은 간격으로 들여다본 횟수라 실행 시간의 비율과 똑같지는 않다.

### `INPLACE`는 어떻게 다를까

<mdl-graph case="inplace">

```text
세션 B   ALTER TABLE ...    → X를 잡고 준비
                            → SU로 낮추고 새 테이블을 만듦
                            → 다시 X를 잡고 파티션마다 통계 계산
세션 C   SELECT, UPDATE     → 새 테이블을 만드는 동안은 안 기다림
세션 D   SELECT             → 통계를 계산하는 동안 오면 기다림
```

</mdl-graph>

`INPLACE, LOCK=NONE`으로 테이블을 재구축하면 [준비할 때](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/sql_table.cc#L13644-L13654) X를 잡았다가 [SU로 낮추고](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/sql_table.cc#L13815-L13828) 새 테이블을 만든다. 다 만들면 다시 X를 잡고 옛 테이블과 바꾼 뒤, InnoDB의 커밋 함수 안에서 [파티션마다 통계를 만든다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/handler/handler0alter.cc#L7946-L7958).

```cpp
  /* TODO: The following code could be executed
  while allowing concurrent access to the table
  (MDL downgrade). */
```

락을 낮추고 해도 되는 작업이라고 적혀 있지만 아직 TODO다.

인덱스만 추가할 때는 테이블을 새로 만들지 않지만, [새 인덱스의 통계](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/handler/handler0alter.cc#L7364-L7372)는 똑같이 X를 쥔 채로 만든다. 128만 행, 파티션 16개 테이블에 인덱스를 추가해 보니 샘플이 2일 때는 7ms, 20일 때는 20ms를 멈췄다. 6번씩 잰 중앙값이다.

## 통계 계산은 얼마나 걸릴까

통계를 만드는 코드는 이렇게 반복한다.

```text
파티션마다
  인덱스마다
    앞에서부터 묶은 컬럼 조합마다
      샘플 페이지를 읽어서 계산
  결과를 통계 테이블에 저장하고 커밋
```

계산하면서 보는 리프 페이지 수를 대략 $R$이라고 하면

$$
R \approx \sum_{p=1}^{P} \sum_{i=1}^{I} \min(S \cdot n_i,\ L_{p,i})
$$

- $P$: 파티션 수. 파티션이 없는 테이블도 [같은 일을 한 번](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/handler/ha_innodb.cc#L7597) 한다.
- $I$: 인덱스 수. [PK부터 시작해서](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/dict/dict0stats.cc#L2043-L2073) 나머지 인덱스를 하나씩 분석한다.
- $S$: 샘플 페이지 수 (`STATS_SAMPLE_PAGES`). 기본값은 20이다.
- $n_i$: 인덱스 $i$에서 통계를 내는 컬럼 조합 수. 유니크가 아닌 세컨더리 인덱스에는 [PK 컬럼도 붙는다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/dict/dict0dict.cc#L3227-L3250). PK가 `id`이고 인덱스가 `(a, b)`면 `a`, `a,b`, `a,b,id`로 3이다.
- $L_{p,i}$: 파티션 $p$에 있는 인덱스 $i$의 리프 페이지 수

$\min$은 [이 조건](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/dict/dict0stats.cc#L1753-L1754) 때문에 붙었다. 봐야 할 샘플이 리프 페이지보다 많으면 리프 페이지를 한 번씩 다 읽는다. 리프 페이지가 100만 장이 넘는 인덱스는 예외가 있다.

```cpp
  if (root_level == 0 || n_sample_pages * n_uniq >
                             std::min<ulint>(index->stat_n_leaf_pages, 1e6)) {
```

$R$은 어림한 값이다. 서로 다른 값이 적은 컬럼은 [샘플을 더 적게 보기도 하고](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/dict/dict0stats.cc#L1952-L1953), 메모리에 있는 페이지는 디스크에서 읽지 않는다.

아래 실험의 기준 테이블을 넣어 보면 이렇다. 파티션은 365개다. PK는 `(id, order_date)`라서 $n_i$가 2이고, 컬럼 하나짜리 세컨더리 인덱스 3개는 뒤에 PK 컬럼 2개가 붙어서 각각 3이다. 인덱스가 충분히 커서 샘플만 본다.

$$
R \approx 365 \times 20 \times (2 + 3 + 3 + 3) = 80300
$$

계산이 끝나면 [파티션마다 저장하고 커밋한다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/dict/dict0stats.cc#L2243-L2255). 저장하는 양은 파티션 수와 [인덱스, 컬럼 조합 수](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/dict/dict0stats.cc#L2325-L2370)에 따라 정해지고 $S$와는 상관없다. 샘플을 줄여도 저장하는 양은 같다.

식에 들어가는 건 파티션, 인덱스, 샘플 수다. 행 수는 $L$을 통해서만 들어가고, 그것도 인덱스가 작을 때만 영향을 준다. 앞의 999행짜리 테이블이 오래 걸린 것도 1,800개 파티션마다 인덱스 9개의 통계를 만들고 저장했기 때문이다.

### 하나씩 바꿔서 재보기

앞의 주문 테이블처럼 1,000만 행, 파티션 365개, 세컨더리 인덱스 3개, 샘플 20을 기준으로 하나씩 바꿔가며 `INSTANT` 컬럼 추가를 쟀다. 인덱스 수만 바꿔 볼 수 있게 이번에는 인덱스를 모두 16바이트 컬럼 하나로 만들었다. 인덱스가 달라져서 기준값도 1,123ms가 아니라 814ms다.

`ALTER`를 하는 동안 다른 세션에서 `SELECT`를 계속 보내고, 그중 제일 오래 멈춘 시간을 적었다. 조건마다 5번에서 9번까지 잰 중앙값이다. 데이터가 모두 메모리에 들어가게 버퍼 풀은 6GB로 뒀다.

| 바꾼 것 | 값 | 계산한 $R$ | `SELECT`가 멈춘 시간 |
|---|---|---|---|
| 파티션 수 $P$ | 90 → 180 → 365 → 730 | 19,800 → 39,600 → 80,300 → 160,600 | 207 → 403 → 814 → 2,000ms |
| 샘플 페이지 수 $S$ | 2 → 5 → 10 → 20 | 8,030 → 20,075 → 40,150 → 80,300 | 263 → 358 → 516 → 814ms |
| 세컨더리 인덱스 수 | 1 → 2 → 3 → 4 → 6 | 36,500 → 58,400 → 80,300 → 102,200 → 146,000 | 391 → 658 → 858 → 1,038 → 1,444ms |
| 컬럼 조합 수 $n_i$ | 3 → 4 → 6 | 36,500 → 43,800 → 58,383 | 341 → 396 → 508ms |
| 전체 행 수 | 100만 → 250만 → 500만 → 1,000만 → 2,000만 | 18,556 → 32,789 → 51,674 → 80,300 → 80,300 | 325 → 505 → 742 → 814 → 826ms |

파티션 수를 바꿀 때는 전체 행 수도 같이 바꿔서 파티션마다 약 2만 7천 행을 맞췄다. 컬럼 조합 수는 세컨더리 인덱스 1개로, 인덱스 키 크기를 32바이트로 똑같이 맞춰서 쟀다. 같은 기준 조건도 다시 재면 814ms와 858ms처럼 조금 다르다.

$R$이 늘면 멈춘 시간도 같이 늘었다. 행 수는 1,000만에서 2,000만으로 늘려도 814ms와 826ms로 거의 그대로였다. 인덱스가 커져서 샘플만 읽기 때문이다. 이 정도 크기부터는 행 수보다 파티션과 인덱스 수가 중요하다.

$R$만으로 설명이 안 되는 것도 있다.

- 샘플을 20에서 2로 줄이면 $R$은 10분의 1이 되는데 멈춘 시간은 3분의 1 정도로만 줄었다. 파티션 365개를 열고 통계를 저장하는 일은 그대로 남는다.
- $R$이 36,500으로 같아도 세컨더리 인덱스 1개는 391ms, 컬럼 조합 3개는 341ms다. 인덱스 키가 각각 16바이트와 32바이트였다. 키가 짧으면 페이지 한 장에 행이 더 많이 들어가서 한 장을 처리하는 데 오래 걸리는 것으로 보인다. 128만 행 테이블에서 키 크기만 바꿔서 재도 4바이트는 21ms, 16바이트는 15ms였다.
- 읽을 페이지가 메모리에 없으면 디스크에서 가져와야 한다. 2,000만 행 테이블을 버퍼 풀 4GB로 쟀을 때는 데이터가 메모리에 다 안 들어갔고, $R$이 같은데도 2,446ms를 멈췄다. 행이 50바이트쯤 더 큰 테이블로 5번 잰 중앙값이다.

식에 없는 것도 있다. 재구축하는 `INPLACE`는 작업 중에 들어온 `INSERT`, `UPDATE` 중 [마지막 남은 것도 X를 쥔 채로 반영한다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/handler/handler0alter.cc#L6969-L6990). 쓰기가 많으면 길어질 수 있는데 이건 재보지 않았다.

### 샘플을 줄이면

위 표에서 샘플을 20에서 2로 줄이면 814ms가 263ms가 됐다.

대신 통계가 부정확해진다. 이 통계는 평소 쿼리가 인덱스를 고를 때도 쓴다. 약 10만 행, 파티션 4개짜리 다른 테이블에서 실행 계획이 잘 바뀌는 조인 쿼리를 일부러 골라 통계를 10번씩 다시 만들어 봤다. 샘플이 20일 때는 10번 모두 같은 계획이었고, 2일 때는 6번이 다른 계획으로 바뀌면서 0.4ms 걸리던 쿼리가 1.5ms가 됐다.

샘플 설정을 되돌려도 통계는 바로 안 바뀐다. `ANALYZE TABLE`을 해야 한다.

## `INSTANT`와 `INPLACE` 중 무엇을 쓸까

컬럼 추가나 삭제는 대부분 `INSTANT`로 한다. `ALGORITHM`을 안 적어도 [가능하면 `INSTANT`를 고른다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/handler/handler0alter.cc#L10214-L10283). 위 실험의 기준 테이블에 컬럼을 추가하며 비교했다. `INSTANT`는 7번, `INPLACE`는 3번 잰 중앙값이다.

| | `INSTANT` | `INPLACE, LOCK=NONE` 재구축 |
|---|---|---|
| `ALTER` 전체 | 0.84초 | 69초 |
| `SELECT`가 제일 오래 멈춘 시간 | 0.81초 | 10.5초 |
| X를 잡는 횟수 | 1번 | 2번 |
| 디스크 | 테이블을 복사할 공간이 필요 없다 | 새 테이블과 임시 파일만큼 더 쓴다 |
| 지운 컬럼의 공간 | 남는다 | 돌려받는다 |
| 횟수 제한 | 컬럼 추가와 삭제로 행 버전 64개까지 | 없다 |

`INPLACE`는 새 테이블을 만드는 동안에는 SU라서 읽기와 쓰기가 된다. 대신 X를 두 번 잡는다. 준비할 때는 0.4초쯤이었는데, 마지막에는 3번 모두 10초 안팎이거나 그보다 길었다.

통계를 계산할 페이지 수는 `INSTANT`와 비슷한데 왜 10배 넘게 걸렸을까? 한 번 더 실행해서 마지막 X를 잡은 뒤 3초 동안 호출 스택을 모아 봤다. 1,480번 모두 통계를 만들고 저장하는 중이었고, 그중 913번은 디스크에서 페이지를 읽고 있었다. 방금 만든 테이블의 페이지가 메모리에 없어서 디스크에서 읽어 온 것이다. 디스크가 느리면 더 길어질 수 있다.

### `INSTANT`를 쓸 때 볼 것

`INSTANT`로 컬럼을 추가하거나 삭제할 때마다 [테이블의 행 버전이 1씩 오른다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/dict/dict0inst.cc#L257-L258). 한 `ALTER`에서 컬럼을 3개 추가해도 1만 오른다. [최댓값은 64다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/include/dict0mem.h#L320-L323). 이걸 넘기면 [`INSTANT`라고 적었을 때만 에러가 나고, 안 적었으면 `INPLACE`로 넘어간다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/handler/handler0alter.cc#L10241-L10251).

작은 테이블에서 64번을 채우고 `ALGORITHM` 없이 한 번 더 실행하니 14ms쯤 걸리던 `ALTER`가 300ms 넘게 걸렸다. 큰 테이블이면 훨씬 오래 걸리니 `ALGORITHM=INSTANT`를 꼭 적는 게 좋다.

컬럼을 지워도 공간은 안 줄어든다. 이미 있던 행은 고치지 않고, [읽을 때 그 컬럼을 건너뛴다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/rem/rec.h#L1196-L1198). 110MB 테이블에서 제일 큰 컬럼을 `INSTANT`로 지웠을 때는 그대로 110MB였고, `INPLACE`로 재구축하니 32MB가 됐다.

`INSTANT`로 되는 작업은 [컬럼 추가, 삭제, 이름 변경](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/handler/handler0alter.cc#L154-L162)과 [기본값 변경](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/handler/handler0alter.cc#L143-L152) 정도다. 인덱스 추가나 PK 변경은 안 된다. [압축 테이블이나 `FULLTEXT` 인덱스가 있는 테이블](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/include/dict0dict.ic#L1370-L1375)에서는 컬럼 추가와 삭제도 안 된다.

### `INPLACE`를 쓸 때 볼 것

작업 중에 들어온 쓰기는 따로 기록해 두는데, [이 기록이 한도를 넘으면](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/row/row0log.cc#L366-L368) `ALTER`가 실패한다. 한도는 `innodb_online_alter_log_max_size`이고 [기본값은 128MB](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/handler/ha_innodb.cc#L22767-L22770)다.

X를 두 번 잡으니 기다릴 수 있는 시점도 두 번이다. 시작할 때는 괜찮았어도 끝날 때 오래 열린 트랜잭션이 있으면 거기서 기다린다. 이때 `lock_wait_timeout`을 넘기면 만들던 테이블을 버리고 처음부터 다시 해야 한다. 100만 행 테이블에서 작업 중에 트랜잭션을 열어 두고 확인했다.

재구축하면 행 버전은 [0으로 돌아간다](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/handler/handler0alter.cc#L4771-L4772). 버전이 많이 쌓였거나 공간을 돌려받아야 할 때 쓰면 된다. 지금 버전은 이렇게 본다.

```sql
SELECT NAME, TOTAL_ROW_VERSIONS
FROM information_schema.INNODB_TABLES
WHERE NAME = 'DB 이름/테이블 이름'
   OR NAME LIKE 'DB 이름/테이블 이름#p#%';
```

## 진단과 예방

### 지금 밀리고 있다면

두 경우 모두 밀린 쿼리의 상태는 `Waiting for table metadata lock`이라 그것만으로는 구분이 안 된다. `ALTER`가 X를 기다리는지 이미 쥐고 있는지 봐야 한다.

```sql
SELECT t.PROCESSLIST_ID, m.LOCK_TYPE, m.LOCK_STATUS,
       t.PROCESSLIST_TIME, t.PROCESSLIST_INFO
FROM performance_schema.metadata_locks m
JOIN performance_schema.threads t ON t.THREAD_ID = m.OWNER_THREAD_ID
WHERE m.OBJECT_TYPE = 'TABLE'
  AND m.OBJECT_SCHEMA = 'DB 이름'
  AND m.OBJECT_NAME = '테이블 이름';
```

`PROCESSLIST_TIME`은 스레드가 지금 상태로 있던 시간이다. 락을 쥔 시간이 아니다. 아래 결과에서는 이 컬럼을 뺐다.

**`PENDING`이면** `ALTER`가 락을 기다리는 중이다.

```text
7   SHARED_READ         GRANTED   NULL
8   SHARED_UPGRADABLE   GRANTED   ALTER TABLE ... ALGORITHM=INSTANT
8   EXCLUSIVE           PENDING   ALTER TABLE ... ALGORITHM=INSTANT
9   SHARED_READ         PENDING   SELECT COUNT(*) ...
```

막고 있는 건 `SHARED_READ`를 쥔 7번이다. 쿼리는 끝나고 트랜잭션만 열려 있어서 실행 중인 쿼리가 `NULL`로 나온다.

`ALTER`를 미뤄도 된다면 `KILL QUERY 8;`로 `ALTER`를 취소한다. 해보니 7번이 열려 있어도 밀려 있던 `SELECT`는 바로 실행됐다.

`ALTER`를 꼭 해야 하면 7번이 무슨 트랜잭션인지 먼저 확인하고, 가능하면 그 세션에서 커밋하거나 롤백한다. `KILL 7;`로 커넥션을 끊으면 커밋하지 않은 변경이 모두 롤백된다. 다른 테이블을 고친 것도 포함된다.

**`GRANTED`이면** `ALTER`가 락을 쥐고 일하는 중이다.

```text
7   EXCLUSIVE     GRANTED   ALTER TABLE ... ALGORITHM=INSTANT
8   SHARED_READ   PENDING   SELECT COUNT(*) ...
```

통계를 만드는 중이라면 끝날 때까지 기다려야 한다. `lock_wait_timeout`은 소용없고, 앞에서 본 [X를 잡은 다음의 주석](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/sql_table.cc#L13859-L13863)에는 이 뒤로 `KILL`을 받아도 무시하고 계속한다고 적혀 있다.

이 조회만으로 통계가 원인이라고 확정할 수는 없다. 여러 번 조회해도 `GRANTED`인지 보고, 확실히 하려면 호출 스택을 봐야 한다. 외래 키가 있는 테이블은 X를 잡은 채로 [연결된 테이블의 락](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/sql_table.cc#L13843-L13846)을 기다리는 중일 수도 있다.

### `ALTER`를 하기 전에

그 테이블을 쓴 트랜잭션이 얼마나 오래 열려 있는지 본다.

```sql
SET SESSION time_zone = 'SYSTEM';

SELECT DISTINCT x.trx_mysql_thread_id,
       TIMESTAMPDIFF(SECOND, x.trx_started, NOW()) AS open_seconds,
       t.PROCESSLIST_INFO
FROM information_schema.innodb_trx x
JOIN performance_schema.threads t ON t.PROCESSLIST_ID = x.trx_mysql_thread_id
JOIN performance_schema.metadata_locks m ON m.OWNER_THREAD_ID = t.THREAD_ID
WHERE m.OBJECT_TYPE = 'TABLE'
  AND m.OBJECT_SCHEMA = 'DB 이름'
  AND m.OBJECT_NAME = '테이블 이름'
ORDER BY open_seconds DESC;
```

첫 줄은 시간대를 맞추려고 넣었다. `trx_started`는 [서버 OS의 시간대](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/handler/i_s.cc#L324-L341)로 나오는데 `NOW()`는 세션의 시간대를 쓴다. OS는 UTC, 세션은 `+09:00`으로 두고 해보니 3초 된 트랜잭션이 9시간 3초로 나왔다.

실행한 순간에 열려 있는 것만 나와서 `ALTER` 직전에 한 번 보는 걸로는 부족하다. 가장 오래된 트랜잭션의 나이를 평소에 메트릭으로 모으고 알림을 걸어 두면 좋다. `mysqld_exporter`를 쓴다면 [`collect.info_schema.innodb_trx`](https://github.com/prometheus/mysqld_exporter/blob/v0.21.0/README.md?plain=1#L129)를 켜면 된다. 기본으로 꺼져 있고, 테이블별이 아니라 서버 전체의 값이다. 여기서도 `NOW()`로 계산하니 MySQL의 `time_zone`이 OS와 다르면 값이 어긋난다.

30초짜리 트랜잭션이 있다면 쿼리도 30초쯤 밀릴 수 있다. 그동안 커넥션이 쌓여도 버틸 수 있는지 보고, 안 되면 트랜잭션을 쪼개거나 긴 트랜잭션이 없는 시간에 `ALTER`를 한다.

확인한 뒤에 긴 트랜잭션이 새로 열릴 수도 있으니 `lock_wait_timeout`은 그래도 걸어 둔다. 타임아웃으로 실패하면 막던 트랜잭션이 끝났는지 보고 다시 한다. 그대로 다시 하면 쿼리가 또 밀린다.

타임아웃으로는 X를 쥐고 일하는 시간을 못 줄인다. 그래서 앞에서 본 $R$도 미리 계산해 본다. 통계 테이블에 파티션마다 인덱스의 리프 페이지 수와 컬럼 조합 수가 저장되어 있어서 쿼리 하나로 구할 수 있다.

```sql
WITH s AS (
  SELECT COALESCE(
    REGEXP_SUBSTR(CREATE_OPTIONS, '(?<=stats_sample_pages=)[0-9]+'),
    @@innodb_stats_persistent_sample_pages) AS pages
  FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = 'DB 이름' AND TABLE_NAME = '테이블 이름'
), i AS (
  SELECT table_name, index_name,
         SUM(stat_name LIKE 'n_diff_pfx%') AS n,
         MAX(IF(stat_name = 'n_leaf_pages', stat_value, 0)) AS leaf
  FROM mysql.innodb_index_stats
  WHERE database_name = 'DB 이름'
    AND (table_name = '테이블 이름' OR table_name LIKE '테이블 이름#p#%')
  GROUP BY table_name, index_name
)
SELECT COUNT(DISTINCT table_name) AS P,
       COUNT(DISTINCT index_name) AS I,
       MAX(s.pages) AS S,
       SUM(LEAST(s.pages * n, leaf)) AS R
FROM i CROSS JOIN s;
```

`I`는 PK까지 센 인덱스 수다. 위 실험의 기준 테이블에서는 `P`가 365, `I`가 4, `S`가 20, `R`이 80,300으로 나왔다. 저장된 값을 읽기만 하고 통계를 다시 계산하지는 않는다. `mysql` 데이터베이스를 읽을 권한이 필요하다.

$R$로 몇 초가 걸릴지는 알 수 없다. 같은 80,300이어도 814ms일 때가 있었고 2,446ms일 때가 있었다. $R$이 수만을 넘으면 `INSTANT`라도 금방 끝날 거라고 생각하지 말고, 비슷한 구조의 테이블로 미리 재보거나 쿼리가 적은 시간에 한다.

## 마무리

`ALTER` 때문에 쿼리가 밀리면 `ALTER`가 요청한 `EXCLUSIVE`의 상태부터 보면 된다. `PENDING`이면 누가 락을 안 놓는지 찾고, `GRANTED`이면 `ALTER`가 락을 쥐고 무슨 일을 하는지 본다.

`INSTANT`는 기존 행을 다시 쓰지 않는다. 대신 컬럼을 추가하거나 삭제하면 통계를 지우고 X를 쥔 채로 다시 만든다. 그래서 행이 적어도 파티션과 인덱스가 많으면 오래 멈출 수 있다.

## 부록

<details>
<summary>이전 버전도 똑같은지</summary>

직접 돌려본 건 8.4.7뿐이고, 나머지는 같은 위치의 소스만 비교했다.

| 버전 | 재구축 `INPLACE` | `INSTANT` 컬럼 추가 |
|---|---|---|
| 5.7.44 | X를 잡은 뒤 통계 재계산 | 기능 없음 |
| 8.0.12 ~ 8.0.44 | X를 잡은 뒤 통계 재계산 | 통계를 지우고 다시 열 때 계산 |
| 8.4.7 | X를 잡은 뒤 통계 재계산 | 통계를 지우고 다시 열 때 계산 |

8.0은 8.0.12, 16, 20, 23, 28, 29, 44를 봤다. `INPLACE`에서 본 TODO 주석은 [5.7.44에도](https://github.com/mysql/mysql-server/blob/mysql-5.7.44/storage/innobase/handler/handler0alter.cc#L8966-L8982) 있다.

</details>

<details>
<summary>MySQL의 다른 락들</summary>

MySQL에는 락이 많다. 자주 나오는 것만 모았다. InnoDB가 잡는 락은 이렇다. 앞에서 로우 락이라고 한 건 이 중 레코드 락, 갭 락, 넥스트 키 락처럼 인덱스 레코드를 기준으로 잡는 락이다.

| 락 | 잠그는 것 | 주로 언제 |
|---|---|---|
| [레코드 락](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/include/lock0lock.h#L972-L977) (record lock) | 인덱스 레코드 하나 | 유니크 키로 한 행을 찾아 고칠 때 |
| [갭 락](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/include/lock0lock.h#L967-L971) (gap lock) | 레코드 바로 앞의 빈 구간 | 그 구간에 새 행이 들어오는 걸 막을 때 |
| [넥스트 키 락](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/include/lock0lock.h#L964-L966) (next-key lock) | 레코드 + 바로 앞의 빈 구간 | `REPEATABLE READ`에서 범위를 잠그며 읽거나 고칠 때 |
| [삽입 의도 락](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/include/lock0lock.h#L978-L983) (insert intention lock) | 행을 넣으려는 빈 구간 | `INSERT`가 다른 세션의 갭 락을 기다릴 때 |
| [의도 락](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/include/lock0types.h#L55-L56) (intention lock: IS, IX) | 테이블 | 행을 잠그기 전에 테이블에 표시해 둘 때 |
| [AUTO-INC 락](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/include/lock0types.h#L59-L60) | 테이블의 자동 증가 값 | 번호를 줄 때. [8.4 기본 설정](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/handler/ha_innodb.cc#L23133-L23142)에서는 보통 안 쓴다 |

[행을 읽는 코드](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/storage/innobase/row/row0sel.cc#L5220-L5230)는 넥스트 키, 레코드, 갭 락 중에서 하나를 고른다. 레코드와 그 앞 구간이 둘 다 필요하면 넥스트 키 락이고, 한쪽만 필요하면 나머지 둘 중 하나다.

MySQL 서버가 잡는 락은 이렇다.

| 락 | 잠그는 것 | 주로 언제 |
|---|---|---|
| 테이블의 메타데이터 락(MDL) | 테이블의 정의 | 테이블을 쓰는 거의 모든 쿼리 |
| [테이블 락](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/mdl.h#L287-L318) (table lock) | 테이블 전체 | `LOCK TABLES ... READ`, `WRITE` |
| [글로벌 락](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/lock.cc#L1045-L1059) (global read lock) | 서버 전체의 쓰기 | `FLUSH TABLES WITH READ LOCK` |
| [백업 락](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/sql_backup_lock.cc#L142-L145) (backup lock) | 백업을 깨뜨릴 수 있는 DDL 등 | `LOCK INSTANCE FOR BACKUP` |
| [네임드 락](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/item_func.cc#L5501-L5503) (named lock) | 내가 정한 이름 | `GET_LOCK('이름', 10)` |

위 표의 락은 모두 `mdl.cc`를 쓴다. 테이블 말고도 스키마, 프로시저, 사용자가 정한 이름까지 [여러 대상](https://github.com/mysql/mysql-server/blob/aa461240270d809bcac336483b886b3d1789d4d9/sql/mdl.h#L376-L396)을 같은 방식으로 잠근다. 이 글에서는 그중 테이블에 잡는 MDL만 다뤘다.

</details>

<script type="module" src="/widgets/mysql-mdl.js"></script>
