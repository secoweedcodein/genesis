import { Routes, Route, Navigate } from 'react-router-dom'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { AppLayout } from '@/components/layout/AppLayout'
import { LoginPage } from '@/pages/Login'
import { RegisterPage } from '@/pages/Register'
import { DashboardPage } from '@/pages/Dashboard'
import { WorkOrdersListPage } from '@/pages/work-orders/WorkOrdersList'
import { WorkOrderFormPage } from '@/pages/work-orders/WorkOrderForm'
import { WorkOrderDetailPage } from '@/pages/work-orders/WorkOrderDetail'
import { VehiclesPage } from '@/pages/vehicles/Vehicles'
import { MachinesPage } from '@/pages/machines/Machines'
import { MachineAssignmentsPage } from '@/pages/machines/MachineAssignments'
import { ChecklistsPage } from '@/pages/checklists/Checklists'
import { ChecklistNewPage } from '@/pages/checklists/ChecklistNew'
import { ChecklistDetailPage } from '@/pages/checklists/ChecklistDetail'
import { UsersPage } from '@/pages/Users'
import { ReportsPage } from '@/pages/Reports'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="work-orders" element={<WorkOrdersListPage />} />
        <Route path="work-orders/new" element={<WorkOrderFormPage />} />
        <Route path="work-orders/:id" element={<WorkOrderDetailPage />} />
        <Route path="work-orders/:id/edit" element={<WorkOrderFormPage />} />
        <Route path="vehicles" element={<VehiclesPage />} />
        <Route path="machines" element={<MachinesPage />} />
        <Route path="machines/assignments" element={<MachineAssignmentsPage />} />
        <Route path="checklists" element={<ChecklistsPage />} />
        <Route path="checklists/new" element={<ChecklistNewPage />} />
        <Route path="checklists/:id" element={<ChecklistDetailPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route
          path="users"
          element={
            <ProtectedRoute roles={['admin']}>
              <UsersPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

