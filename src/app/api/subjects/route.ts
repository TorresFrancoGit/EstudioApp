import { NextResponse } from 'next/server';
import { createSubject, listSubjects, upsertUnit } from '@/lib/db';

export async function GET() {
  return NextResponse.json({ subjects: listSubjects() });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (!body.name || typeof body.name !== 'string' || !body.name.trim()) {
      return NextResponse.json({ error: 'El nombre de la materia es obligatorio.' }, { status: 400 });
    }
    const subject = createSubject({
      name: body.name,
      institution: body.institution,
      career: body.career,
      chair: body.chair,
      year: body.year,
      focusNotes: body.focusNotes,
    });

    const initialUnits = Math.min(10, Math.max(0, Number(body.initialUnits || 0)));
    for (let i = 1; i <= initialUnits; i++) {
      upsertUnit({
        subjectId: subject.id,
        num: i,
        title: `Unidad ${i}`,
      });
    }

    return NextResponse.json({ subject }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error creando materia' },
      { status: 500 },
    );
  }
}
