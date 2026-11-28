import {useCallback, useEffect, useState} from 'react';
import dayjs from 'dayjs';

import QcTestProcessService, {
  QcProcessAction,
  QcTestContext,
  QcTestProcess,
  QcTestWorkspace,
} from '../services/QcTestProcessService';

type TestReference = {
  process_id?: number | string | null;
};

type Options = {
  visible: boolean;
  test: TestReference | null;
  context: QcTestContext | null;
  readOnly?: boolean;
};

const replaceProcess = (
  workspace: QcTestWorkspace | null,
  processId: number | string | null,
  transform: (process: QcTestProcess) => QcTestProcess,
) => workspace ? {
  ...workspace,
  processes: workspace.processes.map(process =>
    String(process.id) === String(processId) ? transform(process) : process,
  ),
} : workspace;

export const useQcTestProcess = ({visible, test, context, readOnly = false}: Options) => {
  const contextSource = context?.source;
  const [workspace, setWorkspace] = useState<QcTestWorkspace | null>(null);
  const [activeProcessId, setActiveProcessId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [equipmentResults, setEquipmentResults] = useState<Array<{id: number; text: string}>>([]);
  const [equipmentLoading, setEquipmentLoading] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const activeProcess = workspace?.processes.find(process => process.id === activeProcessId) || null;

  const applyWorkspace = (nextWorkspace: QcTestWorkspace) => {
    setWorkspace(nextWorkspace);
    setActiveProcessId(
      nextWorkspace.active_process_id ||
      nextWorkspace.processes[nextWorkspace.processes.length - 1]?.id ||
      null,
    );
  };

  useEffect(() => {
    if (!visible || !test || !context) {
      if (!visible) {
        setWorkspace(null);
        setActiveProcessId(null);
        setEquipmentResults([]);
        setError(null);
      }
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    const request = readOnly && test.process_id
      ? QcTestProcessService.view(context.source, test.process_id)
      : QcTestProcessService.open(context);

    request
      .then(data => {
        if (active) applyWorkspace(data);
      })
      .catch(reason => {
        if (active) setError(reason?.message || 'Unable to open QC Test Process.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    visible,
    readOnly,
    test?.process_id,
    context?.source,
    context?.sourceLineId,
    context?.productId,
    context?.specificationLineId,
    context?.batchNumber,
    context?.serialNumber,
    reloadToken,
  ]);

  const updateProcess = (patch: Partial<QcTestProcess>) => {
    setWorkspace(previous => replaceProcess(previous, activeProcessId, process => ({...process, ...patch})));
  };

  const updateLine = (lineId: number, patch: Record<string, any>) => {
    setWorkspace(previous => replaceProcess(previous, activeProcessId, process => ({
      ...process,
      lines: process.lines.map(line => line.id === lineId ? {...line, ...patch} : line),
    })));
  };

  const addEquipment = (equipment: {id: number; text: string}) => {
    if (!activeProcess || activeProcess.equipment.some(row => row.machine_hdr_id === equipment.id)) return;
    updateProcess({
      equipment: [...activeProcess.equipment, {machine_hdr_id: equipment.id, label: equipment.text}],
    });
  };

  const removeEquipment = (machineId: number) => {
    if (!activeProcess) return;
    updateProcess({
      equipment: activeProcess.equipment.filter(row => row.machine_hdr_id !== machineId),
    });
  };

  const searchEquipment = useCallback(async (search: string) => {
    if (!contextSource) return;
    setEquipmentLoading(true);
    setError(null);
    try {
      setEquipmentResults(await QcTestProcessService.searchEquipment(contextSource, search));
    } catch (reason: any) {
      setError(reason?.message || 'Unable to search lab equipment.');
    } finally {
      setEquipmentLoading(false);
    }
  }, [contextSource]);

  const validate = (action: QcProcessAction) => {
    if (!activeProcess) return 'QC Test Process is unavailable.';
    if (!activeProcess.test_started_at || !activeProcess.test_completed_at) {
      return 'Enter Process Test Start and Process Test End.';
    }
    if (workspace?.minimum_test_started_at
      && dayjs(activeProcess.test_started_at).isBefore(dayjs(workspace.minimum_test_started_at))) {
      return `Process Test Start cannot be before GRN receipt date and time ${dayjs(workspace.minimum_test_started_at).format('DD-MM-YYYY HH:mm')}.`;
    }
    if (dayjs(activeProcess.test_started_at).isAfter(dayjs())) {
      return 'Process Test Start cannot be later than the current date and time.';
    }
    if (dayjs(activeProcess.test_completed_at).isAfter(dayjs())) {
      return 'Process Test End cannot be later than the current date and time.';
    }
    if (dayjs(activeProcess.test_completed_at).isBefore(dayjs(activeProcess.test_started_at))) {
      return 'Process Test End cannot be before Process Test Start.';
    }
    if (action === 'draft') return null;

    for (const line of activeProcess.lines) {
      if (activeProcess.test_mode === 'DIRECT') {
        if (activeProcess.result_input_type === 'VISUAL' && !line.result_status) {
          return `${line.name} requires a verification result.`;
        }
        if (activeProcess.result_input_type === 'NUMBER' && String(line.actual_quantity ?? '').trim() === '') {
          return `${line.name} requires a numeric result.`;
        }
        if (activeProcess.result_input_type === 'TEXT' && String(line.result_value ?? '').trim() === '') {
          return `${line.name} requires a text result.`;
        }
      } else if (line.required && String(line.actual_quantity ?? '').trim() === '') {
        return `${line.name} requires Actual Quantity.`;
      }
    }

    if (action === 'final' && activeProcess.test_mode === 'EXPERIMENT'
      && String(activeProcess.final_measurement ?? '').trim() === '') {
      return 'Final Parameter Measurement is required.';
    }
    return null;
  };

  const save = async (action: QcProcessAction) => {
    if (!context || !activeProcess) throw new Error('QC Test Process is unavailable.');
    const validationError = validate(action);
    if (validationError) throw new Error(validationError);

    const elements = activeProcess.lines.reduce<Record<string, any>>((values, line) => {
      values[String(line.id)] = {
        actual_quantity: line.actual_quantity ?? '',
        result_status: line.result_status ?? '',
        result_value: line.result_value ?? '',
        observation: line.observation ?? '',
      };
      return values;
    }, {});

    setSaving(true);
    setError(null);
    try {
      const result = await QcTestProcessService.save(context.source, activeProcess.id, {
        action,
        version_no: activeProcess.version_no,
        test_started_at: activeProcess.test_started_at,
        test_completed_at: activeProcess.test_completed_at,
        process_remarks: activeProcess.process_remarks || '',
        final_measurement: activeProcess.final_measurement || '',
        elements,
        equipment: activeProcess.equipment.map(row => ({machine_hdr_id: row.machine_hdr_id})),
      });
      applyWorkspace(result.data);
      return result;
    } catch (reason: any) {
      const message = reason?.message || 'Unable to save QC Test Process.';
      setError(message);
      throw new Error(message);
    } finally {
      setSaving(false);
    }
  };

  return {
    workspace,
    activeProcess,
    activeProcessId,
    loading,
    saving,
    error,
    equipmentResults,
    equipmentLoading,
    readOnly,
    selectProcess: setActiveProcessId,
    updateProcess,
    updateLine,
    addEquipment,
    removeEquipment,
    searchEquipment,
    save,
    reload: () => setReloadToken(value => value + 1),
  };
};
