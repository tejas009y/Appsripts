/**
 * PayrollModule.gs — Employee_Master and Payroll_Record. Gross wage is
 * pro-rated by attendance: (Present_Days / days_in_month) * Monthly_Wage.
 */

const EmployeeRepository = {
  SHEET: 'Employee_Master',
  all: function () { return BaseRepository.readActive(this.SHEET); },
  byUid: function (uid) { return BaseRepository.findByUid(this.SHEET, uid); },
  insert: function (obj) { return BaseRepository.insert(this.SHEET, 'EMP', obj); }
};

const PayrollRepository = {
  SHEET: 'Payroll_Record',
  all: function () { return BaseRepository.readActive(this.SHEET); },
  insert: function (obj) { return BaseRepository.insert(this.SHEET, 'PAY', obj); }
};

const PayrollService = {

  addEmployee: function (payload, user) {
    const employee = EmployeeRepository.insert({
      Employee_ID: 'E' + new Date().getTime(), Name: payload.name, Role: payload.role || '',
      Department: payload.department || 'Sales', Phone: payload.phone || '',
      Joining_Date: payload.joiningDate || todayStr(), Monthly_Wage: Number(payload.monthlyWage || 0),
      Bank_Name: payload.bankName || '', Account_No: payload.accountNo || '',
      IFSC: payload.ifsc || '', Aadhar_No: payload.aadharNo || ''
    });
    audit('Payroll', 'AddEmployee', employee.Row_UID, user, payload.name);
    return employee;
  },

  listEmployees: function () { return EmployeeRepository.all(); },

  processPayroll: function (payload, user) {
    const employee = EmployeeRepository.byUid(payload.employeeUid);
    if (!employee) throw new Error('Employee not found: ' + payload.employeeUid);

    const monthlyWage = Number(employee.Monthly_Wage);
    const daysInMonth = Number(payload.daysInMonth || 30);
    const presentDays = Number(payload.presentDays);
    const absentDays = daysInMonth - presentDays;
    const grossWage = round2((presentDays / daysInMonth) * monthlyWage);
    const advanceDeducted = Number(payload.advanceDeducted || 0);
    const netWage = round2(grossWage - advanceDeducted);

    if (advanceDeducted > grossWage) {
      throw new Error('Advance deduction (' + advanceDeducted + ') exceeds gross wage (' + grossWage + ') for ' + employee.Name);
    }

    const record = PayrollRepository.insert({
      Employee_UID: employee.Row_UID, Month: payload.month, Year: payload.year,
      Present_Days: presentDays, Absent_Days: absentDays, Gross_Wage: grossWage,
      Advance_Deducted: advanceDeducted, Net_Wage: netWage, Payment_Status: 'Draft',
      Payment_Date: '', Payment_Mode: ''
    });
    audit('Payroll', 'Process', record.Row_UID, user, employee.Name + ' Rs.' + netWage);
    return record;
  },

  markPaid: function (payrollUid, paymentMode, user) {
    const row = BaseRepository.findByUid('Payroll_Record', payrollUid);
    if (!row) throw new Error('Payroll record not found: ' + payrollUid);
    BaseRepository.updateFields('Payroll_Record', row._row, {
      Payment_Status: 'Paid', Payment_Date: todayStr(), Payment_Mode: paymentMode || 'Bank Transfer'
    });
    audit('Payroll', 'MarkPaid', payrollUid, user, paymentMode);
    return { status: 'Paid' };
  },

  listRecords: function (month, year) {
    return PayrollRepository.all().filter(function (r) {
      return (!month || String(r.Month) === String(month)) && (!year || String(r.Year) === String(year));
    });
  }
};

function api_addEmployee(payload) { return PayrollService.addEmployee(payload); }
function api_listEmployees() { return PayrollService.listEmployees(); }
function api_processPayroll(payload) { return PayrollService.processPayroll(payload); }
function api_markPayrollPaid(payrollUid, paymentMode) { return PayrollService.markPaid(payrollUid, paymentMode); }
function api_listPayrollRecords(month, year) { return PayrollService.listRecords(month, year); }
