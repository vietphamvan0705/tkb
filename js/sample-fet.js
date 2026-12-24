/**
 * Sample solved FET file (Mornings-Afternoons mode, conflict-free Vietnamese High School schedule)
 * Allows instant 1-click preview & testing even over file:// without fetch().
 */
(function (global) {
  'use strict';

  function buildSampleFetXml() {
    const days = [
      'Thứ 2 Sáng', 'Thứ 2 Chiều',
      'Thứ 3 Sáng', 'Thứ 3 Chiều',
      'Thứ 4 Sáng', 'Thứ 4 Chiều',
      'Thứ 5 Sáng', 'Thứ 5 Chiều',
      'Thứ 6 Sáng', 'Thứ 6 Chiều',
      'Thứ 7 Sáng', 'Thứ 7 Chiều'
    ];
    const hours = ['Tiết 1', 'Tiết 2', 'Tiết 3', 'Tiết 4', 'Tiết 5'];

    const subjects = [
      'Chào cờ', 'Sinh hoạt lớp', 'Toán', 'Ngữ văn', 'Tiếng Anh',
      'Vật lý', 'Hóa học', 'Sinh học', 'Lịch sử', 'Địa lý',
      'Tin học', 'GDTC', 'GDKT & PL', 'Chuyên đề Toán', 'Chuyên đề Văn', 'Ôn tập Tiếng Anh'
    ];

    const teachers = [
      'Nguyễn Văn Minh',
      'Trần Thị Thu Hà',
      'Phạm Thị Lan Hương',
      'Hoàng Minh Tuấn',
      'Đặng Thu Trang',
      'Vũ Quốc Bảo',
      'Lê Hoàng Nam',
      'Bùi Thị Ngọc Ánh',
      'Đỗ Quang Huy',
      'Ngô Thị Mai Phương',
      'Trịnh Đức Anh',
      'Phan Thanh Tùng'
    ];

    // Conflict-free lesson definitions: [class, subject, teacher, dayName, startHour, duration, room]
    const lessons = [
      // === 10A1 (GVCN: Nguyễn Văn Minh) ===
      ['10A1', 'Chào cờ', 'Nguyễn Văn Minh', 'Thứ 2 Sáng', 'Tiết 1', 1, 'Sân trường'],
      ['10A1', 'Toán', 'Nguyễn Văn Minh', 'Thứ 2 Sáng', 'Tiết 2', 2, 'P.101'],
      ['10A1', 'Tiếng Anh', 'Đặng Thu Trang', 'Thứ 2 Sáng', 'Tiết 4', 1, 'P.101'],
      ['10A1', 'Lịch sử', 'Ngô Thị Mai Phương', 'Thứ 2 Sáng', 'Tiết 5', 1, 'P.101'],

      ['10A1', 'Ngữ văn', 'Phạm Thị Lan Hương', 'Thứ 3 Sáng', 'Tiết 1', 2, 'P.101'],
      ['10A1', 'Vật lý', 'Lê Hoàng Nam', 'Thứ 3 Sáng', 'Tiết 3', 2, 'P.TN Lý'],
      ['10A1', 'Địa lý', 'Trịnh Đức Anh', 'Thứ 3 Sáng', 'Tiết 5', 1, 'P.101'],
      ['10A1', 'Chuyên đề Toán', 'Nguyễn Văn Minh', 'Thứ 3 Chiều', 'Tiết 1', 2, 'P.101'],
      ['10A1', 'GDTC', 'Phan Thanh Tùng', 'Thứ 3 Chiều', 'Tiết 3', 2, 'Nhà đa năng'],

      ['10A1', 'Hóa học', 'Bùi Thị Ngọc Ánh', 'Thứ 4 Sáng', 'Tiết 1', 2, 'P.TN Hóa'],
      ['10A1', 'Tiếng Anh', 'Đặng Thu Trang', 'Thứ 4 Sáng', 'Tiết 3', 1, 'P.101'],
      ['10A1', 'Tin học', 'Đỗ Quang Huy', 'Thứ 4 Sáng', 'Tiết 4', 2, 'Phòng Máy 1'],

      ['10A1', 'Toán', 'Nguyễn Văn Minh', 'Thứ 5 Sáng', 'Tiết 1', 2, 'P.101'],
      ['10A1', 'Ngữ văn', 'Phạm Thị Lan Hương', 'Thứ 5 Sáng', 'Tiết 3', 2, 'P.101'],
      ['10A1', 'Lịch sử', 'Ngô Thị Mai Phương', 'Thứ 5 Sáng', 'Tiết 5', 1, 'P.101'],
      ['10A1', 'Ôn tập Tiếng Anh', 'Đặng Thu Trang', 'Thứ 5 Chiều', 'Tiết 1', 2, 'P.101'],
      ['10A1', 'Chuyên đề Văn', 'Phạm Thị Lan Hương', 'Thứ 5 Chiều', 'Tiết 3', 2, 'P.101'],

      ['10A1', 'Vật lý', 'Lê Hoàng Nam', 'Thứ 6 Sáng', 'Tiết 1', 1, 'P.101'],
      ['10A1', 'Hóa học', 'Bùi Thị Ngọc Ánh', 'Thứ 6 Sáng', 'Tiết 2', 1, 'P.101'],
      ['10A1', 'Tiếng Anh', 'Đặng Thu Trang', 'Thứ 6 Sáng', 'Tiết 3', 1, 'P.101'],
      ['10A1', 'Địa lý', 'Trịnh Đức Anh', 'Thứ 6 Sáng', 'Tiết 4', 1, 'P.101'],

      ['10A1', 'Toán', 'Nguyễn Văn Minh', 'Thứ 7 Sáng', 'Tiết 1', 1, 'P.101'],
      ['10A1', 'Ngữ văn', 'Phạm Thị Lan Hương', 'Thứ 7 Sáng', 'Tiết 2', 1, 'P.101'],
      ['10A1', 'Tin học', 'Đỗ Quang Huy', 'Thứ 7 Sáng', 'Tiết 3', 1, 'Phòng Máy 1'],
      ['10A1', 'Sinh hoạt lớp', 'Nguyễn Văn Minh', 'Thứ 7 Sáng', 'Tiết 5', 1, 'P.101'],

      // === 10A2 (GVCN: Phạm Thị Lan Hương) ===
      ['10A2', 'Chào cờ', 'Phạm Thị Lan Hương', 'Thứ 2 Sáng', 'Tiết 1', 1, 'Sân trường'],
      ['10A2', 'Ngữ văn', 'Phạm Thị Lan Hương', 'Thứ 2 Sáng', 'Tiết 2', 2, 'P.102'],
      ['10A2', 'Toán', 'Trần Thị Thu Hà', 'Thứ 2 Sáng', 'Tiết 4', 2, 'P.102'],
      ['10A2', 'GDTC', 'Phan Thanh Tùng', 'Thứ 2 Chiều', 'Tiết 1', 2, 'Nhà đa năng'],
      ['10A2', 'Ôn tập Tiếng Anh', 'Vũ Quốc Bảo', 'Thứ 2 Chiều', 'Tiết 3', 2, 'P.102'],

      ['10A2', 'Tiếng Anh', 'Vũ Quốc Bảo', 'Thứ 3 Sáng', 'Tiết 1', 2, 'P.102'],
      ['10A2', 'Hóa học', 'Bùi Thị Ngọc Ánh', 'Thứ 3 Sáng', 'Tiết 3', 2, 'P.TN Hóa'],
      ['10A2', 'Lịch sử', 'Ngô Thị Mai Phương', 'Thứ 3 Sáng', 'Tiết 5', 1, 'P.102'],

      ['10A2', 'Vật lý', 'Lê Hoàng Nam', 'Thứ 4 Sáng', 'Tiết 1', 2, 'P.TN Lý'],
      ['10A2', 'Toán', 'Trần Thị Thu Hà', 'Thứ 4 Sáng', 'Tiết 3', 2, 'P.102'],
      ['10A2', 'Địa lý', 'Trịnh Đức Anh', 'Thứ 4 Sáng', 'Tiết 5', 1, 'P.102'],
      ['10A2', 'Chuyên đề Toán', 'Trần Thị Thu Hà', 'Thứ 4 Chiều', 'Tiết 1', 2, 'P.102'],
      ['10A2', 'Chuyên đề Văn', 'Phạm Thị Lan Hương', 'Thứ 4 Chiều', 'Tiết 3', 2, 'P.102'],

      ['10A2', 'Tin học', 'Đỗ Quang Huy', 'Thứ 5 Sáng', 'Tiết 1', 2, 'Phòng Máy 1'],
      ['10A2', 'Tiếng Anh', 'Vũ Quốc Bảo', 'Thứ 5 Sáng', 'Tiết 3', 1, 'P.102'],
      ['10A2', 'Địa lý', 'Trịnh Đức Anh', 'Thứ 5 Sáng', 'Tiết 4', 1, 'P.102'],

      ['10A2', 'Ngữ văn', 'Phạm Thị Lan Hương', 'Thứ 6 Sáng', 'Tiết 1', 2, 'P.102'],
      ['10A2', 'Vật lý', 'Lê Hoàng Nam', 'Thứ 6 Sáng', 'Tiết 3', 1, 'P.102'],
      ['10A2', 'Hóa học', 'Bùi Thị Ngọc Ánh', 'Thứ 6 Sáng', 'Tiết 4', 1, 'P.102'],
      ['10A2', 'Lịch sử', 'Ngô Thị Mai Phương', 'Thứ 6 Sáng', 'Tiết 5', 1, 'P.102'],

      ['10A2', 'Toán', 'Trần Thị Thu Hà', 'Thứ 7 Sáng', 'Tiết 1', 1, 'P.102'],
      ['10A2', 'Tin học', 'Đỗ Quang Huy', 'Thứ 7 Sáng', 'Tiết 2', 1, 'Phòng Máy 1'],
      ['10A2', 'Ngữ văn', 'Phạm Thị Lan Hương', 'Thứ 7 Sáng', 'Tiết 3', 1, 'P.102'],
      ['10A2', 'Sinh hoạt lớp', 'Phạm Thị Lan Hương', 'Thứ 7 Sáng', 'Tiết 5', 1, 'P.102'],

      // === 11A1 (GVCN: Lê Hoàng Nam) ===
      ['11A1', 'Chào cờ', 'Lê Hoàng Nam', 'Thứ 2 Sáng', 'Tiết 1', 1, 'Sân trường'],
      ['11A1', 'Vật lý', 'Lê Hoàng Nam', 'Thứ 2 Sáng', 'Tiết 2', 2, 'P.201'],
      ['11A1', 'Ngữ văn', 'Hoàng Minh Tuấn', 'Thứ 2 Sáng', 'Tiết 4', 2, 'P.201'],
      ['11A1', 'Chuyên đề Toán', 'Nguyễn Văn Minh', 'Thứ 2 Chiều', 'Tiết 1', 2, 'P.201'],
      ['11A1', 'GDTC', 'Phan Thanh Tùng', 'Thứ 2 Chiều', 'Tiết 3', 2, 'Nhà đa năng'],

      ['11A1', 'Toán', 'Nguyễn Văn Minh', 'Thứ 3 Sáng', 'Tiết 1', 2, 'P.201'],
      ['11A1', 'Tiếng Anh', 'Đặng Thu Trang', 'Thứ 3 Sáng', 'Tiết 3', 2, 'P.201'],
      ['11A1', 'Tin học', 'Đỗ Quang Huy', 'Thứ 3 Sáng', 'Tiết 5', 1, 'Phòng Máy 2'],

      ['11A1', 'Ngữ văn', 'Hoàng Minh Tuấn', 'Thứ 4 Sáng', 'Tiết 1', 2, 'P.201'],
      ['11A1', 'Hóa học', 'Bùi Thị Ngọc Ánh', 'Thứ 4 Sáng', 'Tiết 3', 2, 'P.TN Hóa'],
      ['11A1', 'Lịch sử', 'Ngô Thị Mai Phương', 'Thứ 4 Sáng', 'Tiết 5', 1, 'P.201'],

      ['11A1', 'Địa lý', 'Trịnh Đức Anh', 'Thứ 5 Sáng', 'Tiết 1', 2, 'P.201'],
      ['11A1', 'Toán', 'Nguyễn Văn Minh', 'Thứ 5 Sáng', 'Tiết 3', 2, 'P.201'],
      ['11A1', 'Tiếng Anh', 'Đặng Thu Trang', 'Thứ 5 Sáng', 'Tiết 5', 1, 'P.201'],
      ['11A1', 'Chuyên đề Văn', 'Hoàng Minh Tuấn', 'Thứ 5 Chiều', 'Tiết 1', 2, 'P.201'],
      ['11A1', 'Ôn tập Tiếng Anh', 'Đặng Thu Trang', 'Thứ 5 Chiều', 'Tiết 3', 2, 'P.201'],

      ['11A1', 'Tin học', 'Đỗ Quang Huy', 'Thứ 6 Sáng', 'Tiết 1', 2, 'Phòng Máy 2'],
      ['11A1', 'Lịch sử', 'Ngô Thị Mai Phương', 'Thứ 6 Sáng', 'Tiết 3', 1, 'P.201'],
      ['11A1', 'Vật lý', 'Lê Hoàng Nam', 'Thứ 6 Sáng', 'Tiết 4', 1, 'P.201'],

      ['11A1', 'Hóa học', 'Bùi Thị Ngọc Ánh', 'Thứ 7 Sáng', 'Tiết 1', 1, 'P.201'],
      ['11A1', 'Toán', 'Nguyễn Văn Minh', 'Thứ 7 Sáng', 'Tiết 2', 1, 'P.201'],
      ['11A1', 'Ngữ văn', 'Hoàng Minh Tuấn', 'Thứ 7 Sáng', 'Tiết 3', 1, 'P.201'],
      ['11A1', 'Sinh hoạt lớp', 'Lê Hoàng Nam', 'Thứ 7 Sáng', 'Tiết 5', 1, 'P.201'],

      // === 12A1 (GVCN: Trần Thị Thu Hà) ===
      ['12A1', 'Chào cờ', 'Trần Thị Thu Hà', 'Thứ 2 Sáng', 'Tiết 1', 1, 'Sân trường'],
      ['12A1', 'Toán', 'Trần Thị Thu Hà', 'Thứ 2 Sáng', 'Tiết 2', 2, 'P.301'],
      ['12A1', 'Hóa học', 'Bùi Thị Ngọc Ánh', 'Thứ 2 Sáng', 'Tiết 4', 2, 'P.301'],

      ['12A1', 'Ngữ văn', 'Hoàng Minh Tuấn', 'Thứ 3 Sáng', 'Tiết 1', 2, 'P.301'],
      ['12A1', 'Toán', 'Trần Thị Thu Hà', 'Thứ 3 Sáng', 'Tiết 3', 2, 'P.301'],
      ['12A1', 'Tiếng Anh', 'Vũ Quốc Bảo', 'Thứ 3 Sáng', 'Tiết 5', 1, 'P.301'],
      ['12A1', 'Chuyên đề Toán', 'Trần Thị Thu Hà', 'Thứ 3 Chiều', 'Tiết 1', 2, 'P.301'],
      ['12A1', 'Ôn tập Tiếng Anh', 'Vũ Quốc Bảo', 'Thứ 3 Chiều', 'Tiết 3', 2, 'P.301'],

      ['12A1', 'Tin học', 'Đỗ Quang Huy', 'Thứ 4 Sáng', 'Tiết 1', 2, 'Phòng Máy 1'],
      ['12A1', 'Vật lý', 'Lê Hoàng Nam', 'Thứ 4 Sáng', 'Tiết 3', 2, 'P.301'],
      ['12A1', 'Tiếng Anh', 'Vũ Quốc Bảo', 'Thứ 4 Sáng', 'Tiết 5', 1, 'P.301'],
      ['12A1', 'GDTC', 'Phan Thanh Tùng', 'Thứ 4 Chiều', 'Tiết 1', 2, 'Nhà đa năng'],
      ['12A1', 'Chuyên đề Văn', 'Hoàng Minh Tuấn', 'Thứ 4 Chiều', 'Tiết 3', 2, 'P.301'],

      ['12A1', 'Lịch sử', 'Ngô Thị Mai Phương', 'Thứ 5 Sáng', 'Tiết 1', 2, 'P.301'],
      ['12A1', 'Địa lý', 'Trịnh Đức Anh', 'Thứ 5 Sáng', 'Tiết 3', 1, 'P.301'],
      ['12A1', 'Tiếng Anh', 'Vũ Quốc Bảo', 'Thứ 5 Sáng', 'Tiết 4', 2, 'P.301'],

      ['12A1', 'Toán', 'Trần Thị Thu Hà', 'Thứ 6 Sáng', 'Tiết 1', 1, 'P.301'],
      ['12A1', 'Địa lý', 'Trịnh Đức Anh', 'Thứ 6 Sáng', 'Tiết 2', 1, 'P.301'],
      ['12A1', 'Ngữ văn', 'Hoàng Minh Tuấn', 'Thứ 6 Sáng', 'Tiết 3', 2, 'P.301'],
      ['12A1', 'Vật lý', 'Lê Hoàng Nam', 'Thứ 6 Sáng', 'Tiết 5', 1, 'P.301'],

      ['12A1', 'Ngữ văn', 'Hoàng Minh Tuấn', 'Thứ 7 Sáng', 'Tiết 1', 1, 'P.301'],
      ['12A1', 'Hóa học', 'Bùi Thị Ngọc Ánh', 'Thứ 7 Sáng', 'Tiết 2', 1, 'P.301'],
      ['12A1', 'Lịch sử', 'Ngô Thị Mai Phương', 'Thứ 7 Sáng', 'Tiết 3', 1, 'P.301'],
      ['12A1', 'Sinh hoạt lớp', 'Trần Thị Thu Hà', 'Thứ 7 Sáng', 'Tiết 5', 1, 'P.301']
    ];

    const esc = (s) =>
      String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml += '<fet version="6.28.0">\n';
    xml += '  <Mode>Mornings-Afternoons</Mode>\n';
    xml += '  <Institution_Name>TRƯỜNG THPT NGUYỄN DU</Institution_Name>\n';
    xml += '  <Comments>Dữ liệu mẫu Thời khóa biểu 2 buổi Sáng - Chiều</Comments>\n';

    xml += '  <Days_List>\n';
    xml += `    <Number_of_Days>${days.length}</Number_of_Days>\n`;
    days.forEach((d) => {
      xml += `    <Day><Name>${esc(d)}</Name></Day>\n`;
    });
    xml += '  </Days_List>\n';

    xml += '  <Hours_List>\n';
    xml += `    <Number_of_Hours>${hours.length}</Number_of_Hours>\n`;
    hours.forEach((h) => {
      xml += `    <Hour><Name>${esc(h)}</Name></Hour>\n`;
    });
    xml += '  </Hours_List>\n';

    xml += '  <Subjects_List>\n';
    subjects.forEach((s) => {
      xml += `    <Subject><Name>${esc(s)}</Name></Subject>\n`;
    });
    xml += '  </Subjects_List>\n';

    xml += '  <Teachers_List>\n';
    teachers.forEach((t) => {
      xml += `    <Teacher><Name>${esc(t)}</Name></Teacher>\n`;
    });
    xml += '  </Teachers_List>\n';

    xml += '  <Students_List>\n';
    xml += '    <Year>\n      <Name>Khối 10</Name>\n';
    xml += '      <Group><Name>10A1</Name></Group>\n';
    xml += '      <Group><Name>10A2</Name></Group>\n';
    xml += '    </Year>\n';
    xml += '    <Year>\n      <Name>Khối 11</Name>\n';
    xml += '      <Group><Name>11A1</Name></Group>\n';
    xml += '    </Year>\n';
    xml += '    <Year>\n      <Name>Khối 12</Name>\n';
    xml += '      <Group><Name>12A1</Name></Group>\n';
    xml += '    </Year>\n';
    xml += '  </Students_List>\n';

    xml += '  <Activities_List>\n';
    lessons.forEach((item, idx) => {
      const [cls, subj, tchr, , , dur] = item;
      const id = idx + 1;
      xml += '    <Activity>\n';
      xml += `      <Teacher>${esc(tchr)}</Teacher>\n`;
      xml += `      <Subject>${esc(subj)}</Subject>\n`;
      xml += `      <Students>${esc(cls)}</Students>\n`;
      xml += `      <Duration>${dur}</Duration>\n`;
      xml += `      <Total_Duration>${dur}</Total_Duration>\n`;
      xml += `      <Id>${id}</Id>\n`;
      xml += `      <Activity_Group_Id>${id}</Activity_Group_Id>\n`;
      xml += '      <Active>true</Active>\n';
      xml += '    </Activity>\n';
    });
    xml += '  </Activities_List>\n';

    xml += '  <Time_Constraints_List>\n';
    lessons.forEach((item, idx) => {
      const [, , , dayName, startHour] = item;
      const id = idx + 1;
      xml += '    <ConstraintActivityPreferredStartingTime>\n';
      xml += '      <Weight_Percentage>100</Weight_Percentage>\n';
      xml += `      <Activity_Id>${id}</Activity_Id>\n`;
      xml += `      <Preferred_Day>${esc(dayName)}</Preferred_Day>\n`;
      xml += `      <Preferred_Hour>${esc(startHour)}</Preferred_Hour>\n`;
      xml += '      <Permanently_Locked>true</Permanently_Locked>\n';
      xml += '      <Active>true</Active>\n';
      xml += '    </ConstraintActivityPreferredStartingTime>\n';
    });
    xml += '  </Time_Constraints_List>\n';

    xml += '  <Space_Constraints_List>\n';
    lessons.forEach((item, idx) => {
      const [, , , , , , room] = item;
      if (!room) return;
      const id = idx + 1;
      xml += '    <ConstraintActivityPreferredRoom>\n';
      xml += '      <Weight_Percentage>100</Weight_Percentage>\n';
      xml += `      <Activity_Id>${id}</Activity_Id>\n`;
      xml += `      <Room>${esc(room)}</Room>\n`;
      xml += '      <Permanently_Locked>true</Permanently_Locked>\n';
      xml += '      <Active>true</Active>\n';
      xml += '    </ConstraintActivityPreferredRoom>\n';
    });
    xml += '  </Space_Constraints_List>\n';
    xml += '</fet>\n';
    return xml;
  }

  global.SampleFET = {
    getXml: buildSampleFetXml
  };
})(window);
