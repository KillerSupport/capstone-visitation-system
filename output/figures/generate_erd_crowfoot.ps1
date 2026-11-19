Add-Type -AssemblyName System.Drawing

$W = 3500
$H = 5700
$Out = Join-Path (Get-Location) 'output/figures/figure-6-erd-crow-foot-vertical.png'
$bmp = [System.Drawing.Bitmap]::new($W, $H)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g.Clear([System.Drawing.Color]::White)

$ink = [System.Drawing.Color]::FromArgb(36, 42, 49)
$grid = [System.Drawing.Color]::FromArgb(184, 191, 198)
$header = [System.Drawing.Color]::FromArgb(230, 234, 239)
$bodyFont = [System.Drawing.Font]::new('Arial', 46, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$headFont = [System.Drawing.Font]::new('Arial', 44, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$colFont = [System.Drawing.Font]::new('Arial', 30, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$titleFont = [System.Drawing.Font]::new('Arial', 66, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$subFont = [System.Drawing.Font]::new('Arial', 36, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$footFont = [System.Drawing.Font]::new('Arial', 30, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$boldFont = [System.Drawing.Font]::new('Arial', 32, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$pen = [System.Drawing.Pen]::new($ink, 5)
$borderPen = [System.Drawing.Pen]::new($ink, 4)
$gridPen = [System.Drawing.Pen]::new($grid, 1.5)
$brush = [System.Drawing.SolidBrush]::new($ink)
$whiteBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::White)
$headerBrush = [System.Drawing.SolidBrush]::new($header)
$fmtCenter = [System.Drawing.StringFormat]::new()
$fmtCenter.Alignment = [System.Drawing.StringAlignment]::Center
$fmtCenter.LineAlignment = [System.Drawing.StringAlignment]::Center
$fmtNear = [System.Drawing.StringFormat]::new()
$fmtNear.Alignment = [System.Drawing.StringAlignment]::Near
$fmtNear.LineAlignment = [System.Drawing.StringAlignment]::Center
$global:g = $g
$global:pen = $pen
$global:whiteBrush = $whiteBrush
$global:fmtCenter = $fmtCenter
$global:fmtNear = $fmtNear
$global:footFont = $footFont
$global:ink = $ink

function DrawText($text, $font, $color, [single]$x, [single]$y, [single]$w, [single]$h, $center = $false) {
  $b = [System.Drawing.SolidBrush]::new($color)
  $fmt = if ($center) { $global:fmtCenter } else { $global:fmtNear }
  $global:g.DrawString([string]$text, $font, $b, [System.Drawing.RectangleF]::new($x,$y,$w,$h), $fmt)
  $b.Dispose()
}

function MakeRows($items) {
  $result = [System.Collections.Generic.List[object]]::new()
  foreach ($item in $items) { $result.Add([pscustomobject]@{ Field=$item[0]; Type=$item[1]; Key=$item[2] }) }
  return ,$result.ToArray()
}

$tables = @(
  @{ Name='jail_facilities'; X=150; Y=150; Rows=(MakeRows @(
    @('id','VARCHAR(100)','PK'), @('name','VARCHAR(200)',''), @('region','VARCHAR(100)',''), @('municipality','VARCHAR(100)',''),
    @('visiting_days','TEXT',''), @('visiting_hours','TEXT',''), @('capacity_per_slot','INT','')
  ))},
  @{ Name='users'; X=1650; Y=150; Rows=(MakeRows @(
    @('id','INT','PK'), @('email','VARCHAR(255)','UQ'), @('mobile_number','VARCHAR(30)','UQ'), @('password','VARCHAR(255)',''), @('role','VARCHAR(50)',''), @('account_status','VARCHAR(50)','')
  ))},
  @{ Name='visitor_qr_identities'; X=1650; Y=1650; Rows=(MakeRows @(
    @('id','BIGINT','PK'), @('visitor_record_id','BIGINT','FK/UQ'), @('qr_token','CHAR(64)','UQ'), @('created_at','DATETIME','')
  ))},
  @{ Name='pdls'; X=150; Y=900; Rows=(MakeRows @(
    @('id','VARCHAR(100)','PK'), @('pdl_number','VARCHAR(100)','UQ'), @('first_name','VARCHAR(100)',''), @('last_name','VARCHAR(100)',''),
    @('jail_facility_id','VARCHAR(100)','FK*'), @('cell_dormitory','VARCHAR(200)',''), @('status','VARCHAR(50)','')
  ))},
  @{ Name='pdl_visitor_assignments'; X=1650; Y=2400; Rows=(MakeRows @(
    @('id','BIGINT','PK'), @('visitor_record_id','BIGINT','FK'), @('pdl_id','VARCHAR(100)','FK'), @('relationship','VARCHAR(100)',''),
    @('status','VARCHAR(20)',''), @('approved_by','INT','FK'), @('approved_at','DATETIME',''), @('revoked_by','INT NULL','FK'), @('revoked_at','DATETIME NULL','')
  ))},
  @{ Name='visitor_records'; X=1650; Y=900; Rows=(MakeRows @(
    @('id','BIGINT','PK'), @('visitor_code','VARCHAR(40)','UQ'), @('full_name','VARCHAR(255)',''), @('contact_number','VARCHAR(50)',''),
    @('contact_email','VARCHAR(255) NULL',''), @('status','VARCHAR(20)',''), @('created_by','INT NULL','FK'),
    @('archived_by','INT NULL','FK'), @('legacy_user_id','INT NULL','FK/UQ')
  ))},
  @{ Name='pdl_visitation_schedules'; X=150; Y=1650; Rows=(MakeRows @(
    @('pdl_id','VARCHAR(100)','PK/FK'), @('weekday','TINYINT',''), @('version','INT',''), @('updated_by','INT','FK'), @('updated_at','DATETIME','')
  ))},
  @{ Name='pdl_visitor_assignment_events'; X=1650; Y=3150; Rows=(MakeRows @(
    @('id','BIGINT','PK'), @('assignment_id','BIGINT','FK'), @('action','VARCHAR(20)',''), @('relationship','VARCHAR(100) NULL',''),
    @('actor_user_id','INT NULL','FK'), @('occurred_at','DATETIME','')
  ))},
  @{ Name='visitor_restrictions'; X=1650; Y=3900; Rows=(MakeRows @(
    @('id','BIGINT','PK'), @('visitor_record_id','BIGINT','FK'), @('scope','VARCHAR(20)',''), @('pdl_id','VARCHAR(100) NULL','FK'),
    @('reason','VARCHAR(120)',''), @('status','VARCHAR(20)',''), @('effective_at','DATETIME',''), @('expires_at','DATETIME NULL',''),
    @('processed_by','INT','FK'), @('removed_by','INT NULL','FK')
  ))},
  @{ Name='visitor_pdl_schedule_events'; X=150; Y=2400; Rows=(MakeRows @(
    @('id','BIGINT','PK'), @('pdl_id','VARCHAR(100)','FK'), @('previous_weekday','TINYINT NULL',''), @('new_weekday','TINYINT',''),
    @('reason','TEXT',''), @('changed_by','INT','FK'), @('changed_at','DATETIME','')
  ))},
  @{ Name='guest_visitation_logs'; X=1650; Y=4650; Rows=(MakeRows @(
    @('id','VARCHAR(40)','PK'), @('visitor_record_id','BIGINT','FK'), @('visit_date','DATE',''), @('time_in','DATETIME',''),
    @('time_out','DATETIME NULL',''), @('purpose_of_visit','VARCHAR(255)',''), @('checked_in_by','INT','FK'), @('checked_out_by','INT NULL','FK')
  ))},
  @{ Name='pdl_visitation_logs'; X=150; Y=3150; Rows=(MakeRows @(
    @('id','VARCHAR(40)','PK'), @('visitor_record_id','BIGINT','FK'), @('pdl_id','VARCHAR(100)','FK'), @('visit_date','DATE',''),
    @('time_in','DATETIME',''), @('time_out','DATETIME NULL',''), @('checked_in_by','INT','FK'), @('checked_out_by','INT NULL','FK')
  ))}
)

$cardWidth = 1100
$titleH = 64
$colsH = 48
$rowH = 56
$cards = @{}
$global:cards = $cards

DrawText 'ENTITY RELATIONSHIP DIAGRAM' $titleFont $ink 80 16 3340 82 $true
DrawText 'BJMP visitation management system  |  Crows Foot relationships' $subFont $ink 80 100 3340 52 $true

foreach ($t in $tables) {
  $rows = @($t.Rows)
  $h = $titleH + $colsH + ($rowH * $rows.Count)
  $r = [System.Drawing.RectangleF]::new($t.X,$t.Y,$cardWidth,$h)
  $g.FillRectangle($whiteBrush,$r)
  $g.FillRectangle($headerBrush,[System.Drawing.RectangleF]::new($t.X,$t.Y,$cardWidth,$titleH))
  $g.DrawRectangle($borderPen,$t.X,$t.Y,$cardWidth,$h)
  $g.DrawLine($gridPen,$t.X,$t.Y+$titleH,$t.X+$cardWidth,$t.Y+$titleH)
  $g.DrawLine($gridPen,$t.X,$t.Y+$titleH+$colsH,$t.X+$cardWidth,$t.Y+$titleH+$colsH)
  $g.DrawLine($gridPen,$t.X+500,$t.Y+$titleH,$t.X+500,$t.Y+$h)
  $g.DrawLine($gridPen,$t.X+900,$t.Y+$titleH,$t.X+900,$t.Y+$h)
  DrawText $t.Name $headFont $ink $t.X ($t.Y+1) $cardWidth ($titleH-2) $true
  DrawText 'Field' $colFont $ink ($t.X+15) ($t.Y+$titleH) 470 $colsH
  DrawText 'Data type' $colFont $ink ($t.X+510) ($t.Y+$titleH) 370 $colsH
  DrawText 'Key' $colFont $ink ($t.X+910) ($t.Y+$titleH) 170 $colsH $true
  for ($i=0; $i -lt $rows.Count; $i++) {
    $ry = $t.Y+$titleH+$colsH+($i*$rowH)
    $g.DrawLine($gridPen,$t.X,$ry+$rowH,$t.X+$cardWidth,$ry+$rowH)
    DrawText $rows[$i].Field $bodyFont $ink ($t.X+15) $ry 475 $rowH
    DrawText $rows[$i].Type $bodyFont $ink ($t.X+510) $ry 380 $rowH
    DrawText $rows[$i].Key $bodyFont $ink ($t.X+905) $ry 170 $rowH $true
  }
  $cards[$t.Name] = [pscustomobject]@{ X=$t.X; Y=$t.Y; W=$cardWidth; H=$h; Rows=$rows; RowH=$rowH; TitleH=$titleH; ColsH=$colsH }
}

function RowY($tableName, $fieldName) {
  $c = $global:cards[$tableName]
  for ($i=0; $i -lt $c.Rows.Count; $i++) { if ($c.Rows[$i].Field -eq $fieldName) { return [single]($c.Y+$c.TitleH+$c.ColsH+($i*$c.RowH)+($c.RowH/2)) } }
  return [single]($c.Y+$c.H/2)
}

function Pt([single]$x,[single]$y) { return [System.Drawing.PointF]::new($x,$y) }

function DrawMark($anchor, $toward, [string]$kind) {
  $dx = [single]($toward.X-$anchor.X); $dy = [single]($toward.Y-$anchor.Y)
  $len = [Math]::Sqrt(($dx*$dx)+($dy*$dy)); if ($len -lt 1) { return }
  $ux = $dx/$len; $uy = $dy/$len; $nx = -$uy; $ny = $ux
  $drawBar = { param($d) $x=$anchor.X+($ux*$d); $y=$anchor.Y+($uy*$d); $global:g.DrawLine($global:pen,($x-$nx*13),($y-$ny*13),($x+$nx*13),($y+$ny*13)) }.GetNewClosure()
  $drawCircle = { param($d) $x=$anchor.X+($ux*$d); $y=$anchor.Y+($uy*$d); $rr=10; $global:g.FillEllipse($global:whiteBrush,($x-$rr),($y-$rr),($rr*2),($rr*2)); $global:g.DrawEllipse($global:pen,($x-$rr),($y-$rr),($rr*2),($rr*2)) }.GetNewClosure()
  $drawFoot = { $vx=$anchor.X+($ux*27); $vy=$anchor.Y+($uy*27); $tx=$anchor.X+($ux*48); $ty=$anchor.Y+($uy*48); foreach($s in @(-15,0,15)){ $ex=$tx+($nx*$s); $ey=$ty+($ny*$s); $global:g.DrawLine($global:pen,$vx,$vy,$ex,$ey) } }.GetNewClosure()
  switch ($kind) {
    'one' { & $drawBar 14; & $drawBar 35 }
    'zeroone' { & $drawCircle 15; & $drawBar 40 }
    'many' { & $drawBar 15; & $drawFoot }
    'zeromany' { & $drawCircle 14; & $drawFoot }
  }
}

function DrawRel($coords, [string]$startKind, [string]$endKind, [string]$label, [single]$lx, [single]$ly, [single]$lw=210, [bool]$dashed=$false) {
  $pts = [System.Collections.Generic.List[System.Drawing.PointF]]::new()
  foreach ($c in $coords) { $pts.Add((Pt $c[0] $c[1])) }
  $arr = $pts.ToArray()
  $sDx = [single]($arr[1].X-$arr[0].X); $sDy = [single]($arr[1].Y-$arr[0].Y)
  $sLen = [Math]::Sqrt(($sDx*$sDx)+($sDy*$sDy)); $sTrim=[Math]::Min(54,($sLen*0.95))
  $eDx = [single]($arr[$arr.Length-2].X-$arr[$arr.Length-1].X); $eDy = [single]($arr[$arr.Length-2].Y-$arr[$arr.Length-1].Y)
  $eLen = [Math]::Sqrt(($eDx*$eDx)+($eDy*$eDy)); $eTrim=[Math]::Min(54,($eLen*0.95))
  $linePts = [System.Collections.Generic.List[System.Drawing.PointF]]::new()
  $linePts.Add((Pt ($arr[0].X+(($sDx/$sLen)*$sTrim)) ($arr[0].Y+(($sDy/$sLen)*$sTrim))))
  for ($i=1; $i -lt ($arr.Length-1); $i++) { $linePts.Add($arr[$i]) }
  $linePts.Add((Pt ($arr[$arr.Length-1].X+(($eDx/$eLen)*$eTrim)) ($arr[$arr.Length-1].Y+(($eDy/$eLen)*$eTrim))))
  if ($dashed) { $global:pen.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash }
  $global:g.DrawLines($global:pen,$linePts.ToArray())
  $global:pen.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Solid
  DrawMark $arr[0] $arr[1] $startKind
  DrawMark $arr[$arr.Length-1] $arr[$arr.Length-2] $endKind
  if ($label) {
    $b = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::White)
    $global:g.FillRectangle($b,$lx,$ly,$lw,42)
    $b.Dispose()
    DrawText $label $global:footFont $global:ink $lx $ly $lw 42 $true
  }
}

# Crow's Foot key: one = exactly one; zeroone = optional one; zeromany = zero or more.
$facility=$cards['jail_facilities']; $pdl=$cards['pdls']; $users=$cards['users']; $assign=$cards['pdl_visitor_assignments']; $records=$cards['visitor_records']
$schedule=$cards['pdl_visitation_schedules']; $events=$cards['pdl_visitor_assignment_events']; $qr=$cards['visitor_qr_identities']
$restriction=$cards['visitor_restrictions']; $schedEvents=$cards['visitor_pdl_schedule_events']; $pdlLogs=$cards['pdl_visitation_logs']; $guestLogs=$cards['guest_visitation_logs']

# Facility and PDL relationships. The facility connector is dashed because the SQL stores the ID but does not enforce an FK.
DrawRel @(@(700,($facility.Y+$facility.H)),@(700,$pdl.Y)) 'one' 'zeromany' '' 0 0 210 $true
DrawRel @(@(700,($pdl.Y+$pdl.H)),@(700,$schedule.Y)) 'one' 'zeroone' 'pdl_id' 730 1480 190
DrawRel @(@($pdl.X,1230),@(20,1230),@(20,(RowY 'visitor_pdl_schedule_events' 'pdl_id')),@($schedEvents.X,(RowY 'visitor_pdl_schedule_events' 'pdl_id'))) 'one' 'zeromany' 'pdl_id' 30 2080 180
DrawRel @(@($pdl.X,1300),@(85,1300),@(85,(RowY 'pdl_visitation_logs' 'pdl_id')),@($pdlLogs.X,(RowY 'pdl_visitation_logs' 'pdl_id'))) 'one' 'zeromany' 'pdl_id' 88 2770 180

# PDL assignments and restrictions.
DrawRel @(@(($pdl.X+$pdl.W),1260),@(1310,1260),@(1310,(RowY 'pdl_visitor_assignments' 'pdl_id')),@($assign.X,(RowY 'pdl_visitor_assignments' 'pdl_id'))) 'one' 'zeromany' '' 0 0
DrawRel @(@(($pdl.X+$pdl.W),1350),@(1355,1350),@(1355,(RowY 'visitor_restrictions' 'pdl_id')),@($restriction.X,(RowY 'visitor_restrictions' 'pdl_id'))) 'zeroone' 'zeromany' '' 0 0

# Visitor records connect to their QR identity, approved PDL links, restrictions, and visit logs.
DrawRel @(@(2200,($records.Y+$records.H)),@(2200,$qr.Y)) 'one' 'zeroone' 'visitor_record_id' 2240 1560 300
DrawRel @(@(($records.X+$records.W),1100),@(2820,1100),@(2820,(RowY 'pdl_visitor_assignments' 'visitor_record_id')),@(($assign.X+$assign.W),(RowY 'pdl_visitor_assignments' 'visitor_record_id'))) 'one' 'zeromany' '' 0 0
DrawRel @(@(($records.X+$records.W),1160),@(2870,1160),@(2870,(RowY 'visitor_restrictions' 'visitor_record_id')),@(($restriction.X+$restriction.W),(RowY 'visitor_restrictions' 'visitor_record_id'))) 'one' 'zeromany' '' 0 0
DrawRel @(@(($records.X+$records.W),1220),@(2920,1220),@(2920,(RowY 'guest_visitation_logs' 'visitor_record_id')),@(($guestLogs.X+$guestLogs.W),(RowY 'guest_visitation_logs' 'visitor_record_id'))) 'one' 'zeromany' '' 0 0
DrawRel @(@($records.X,1200),@(1400,1200),@(1400,(RowY 'pdl_visitation_logs' 'visitor_record_id')),@(($pdlLogs.X+$pdlLogs.W),(RowY 'pdl_visitation_logs' 'visitor_record_id'))) 'one' 'zeromany' '' 0 0

# Assignment history.
DrawRel @(@(2200,($assign.Y+$assign.H)),@(2200,$events.Y)) 'one' 'zeromany' 'assignment_id' 2240 3070 250

# Staff references to visitor records, assignments, schedules, events, restrictions, and both gate logs.
DrawRel @(@(2200,($users.Y+$users.H)),@(2200,$records.Y)) 'zeroone' 'zeromany' 'created_by (optional)' 2240 730 320
DrawRel @(@(($users.X+$users.W),210),@(2970,210),@(2970,(RowY 'visitor_records' 'archived_by')),@(($records.X+$records.W),(RowY 'visitor_records' 'archived_by'))) 'zeroone' 'zeromany' '' 0 0
DrawRel @(@(($users.X+$users.W),245),@(3020,245),@(3020,(RowY 'visitor_records' 'legacy_user_id')),@(($records.X+$records.W),(RowY 'visitor_records' 'legacy_user_id'))) 'zeroone' 'zeroone' '' 0 0
DrawRel @(@(($users.X+$users.W),280),@(3070,280),@(3070,(RowY 'pdl_visitor_assignments' 'approved_by')),@(($assign.X+$assign.W),(RowY 'pdl_visitor_assignments' 'approved_by'))) 'one' 'zeromany' '' 0 0
DrawRel @(@(($users.X+$users.W),315),@(3120,315),@(3120,(RowY 'pdl_visitor_assignments' 'revoked_by')),@(($assign.X+$assign.W),(RowY 'pdl_visitor_assignments' 'revoked_by'))) 'zeroone' 'zeromany' '' 0 0
DrawRel @(@(($users.X+$users.W),350),@(3170,350),@(3170,(RowY 'pdl_visitor_assignment_events' 'actor_user_id')),@(($events.X+$events.W),(RowY 'pdl_visitor_assignment_events' 'actor_user_id'))) 'zeroone' 'zeromany' '' 0 0
DrawRel @(@($users.X,420),@(1580,420),@(1580,(RowY 'pdl_visitation_schedules' 'updated_by')),@(($schedule.X+$schedule.W),(RowY 'pdl_visitation_schedules' 'updated_by'))) 'one' 'zeromany' '' 0 0
DrawRel @(@($users.X,380),@(1535,380),@(1535,(RowY 'visitor_pdl_schedule_events' 'changed_by')),@(($schedEvents.X+$schedEvents.W),(RowY 'visitor_pdl_schedule_events' 'changed_by'))) 'one' 'zeromany' '' 0 0
DrawRel @(@($users.X,410),@(1445,410),@(1445,(RowY 'pdl_visitation_logs' 'checked_in_by')),@(($pdlLogs.X+$pdlLogs.W),(RowY 'pdl_visitation_logs' 'checked_in_by'))) 'one' 'zeromany' '' 0 0
DrawRel @(@($users.X,445),@(1490,445),@(1490,(RowY 'pdl_visitation_logs' 'checked_out_by')),@(($pdlLogs.X+$pdlLogs.W),(RowY 'pdl_visitation_logs' 'checked_out_by'))) 'zeroone' 'zeromany' '' 0 0
DrawRel @(@(($users.X+$users.W),380),@(3220,380),@(3220,(RowY 'visitor_restrictions' 'processed_by')),@(($restriction.X+$restriction.W),(RowY 'visitor_restrictions' 'processed_by'))) 'one' 'zeromany' '' 0 0
DrawRel @(@(($users.X+$users.W),410),@(3270,410),@(3270,(RowY 'visitor_restrictions' 'removed_by')),@(($restriction.X+$restriction.W),(RowY 'visitor_restrictions' 'removed_by'))) 'zeroone' 'zeromany' '' 0 0
DrawRel @(@(($users.X+$users.W),445),@(3320,445),@(3320,(RowY 'guest_visitation_logs' 'checked_in_by')),@(($guestLogs.X+$guestLogs.W),(RowY 'guest_visitation_logs' 'checked_in_by'))) 'one' 'zeromany' '' 0 0
DrawRel @(@(($users.X+$users.W),475),@(3370,475),@(3370,(RowY 'guest_visitation_logs' 'checked_out_by')),@(($guestLogs.X+$guestLogs.W),(RowY 'guest_visitation_logs' 'checked_out_by'))) 'zeroone' 'zeromany' '' 0 0

# A standalone configuration note explains why visitation_policy is not an ERD entity with a foreign-key connector.
$notePen = [System.Drawing.Pen]::new($grid,3)
$notePen.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash
$g.DrawRectangle($notePen,150,5285,3200,150)
$notePen.Dispose()
DrawText 'STANDALONE CONFIGURATION (not a foreign-key relationship)' $boldFont $ink 180 5295 3140 44 $true
DrawText 'visitation_policy stores the global visitor_limit (default 7). It has no FK; the limit is applied as a system rule.' $footFont $ink 180 5340 3140 70 $true

DrawText 'Crows Foot:  || exactly one    o| zero or one    o< zero or more' $boldFont $ink 150 5450 3200 44 $true
DrawText '* Dashed facility line is an application association; the current SQL does not enforce jail_facility_id as an FK.' $footFont $ink 150 5500 3200 44 $true
DrawText 'Visitors are staff-managed records, not login accounts. PDL and Guest visits use separate logs.' $footFont $ink 150 5550 3200 44 $true

$bmp.Save($Out,[System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
Write-Output $Out
