-- How many books per shelf still have no name: the numbers the app shows under Scan.
select json_build_object('counted', current_date, 'unread', json_object_agg(label, n order by label))
from (
  select c.label, count(p.id) as n
  from compartment c
  left join placement p on p.compartment_id = c.id
    and p.kind <> 'non_book' and p.copy_id is null
    and not exists (
      select 1 from review_item r
      where r.detection_id = p.detection_id and r.status = 'open'
    )
  group by c.label
) shelves;
