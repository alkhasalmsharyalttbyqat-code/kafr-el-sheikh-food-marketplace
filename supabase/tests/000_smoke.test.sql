begin;
select plan(1);
select ok(true, 'pgTAP harness is wired');
select * from finish();
rollback;
